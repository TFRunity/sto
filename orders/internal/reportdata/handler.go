package reportdata

import (
	"context"
	"fmt"
	"time"

	"github.com/AlexeBabanov/sto/chassis/rabbit"
	wire "github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/AlexeBabanov/sto/orders/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func NewHandler(pool *pgxpool.Pool) rabbit.Handler {
	return func(ctx context.Context, event string, body []byte) error {
		if event != wire.Requested {
			return fmt.Errorf("unexpected Orders report event %q", event)
		}
		command, err := wire.ReadCommand(body, wire.Orders)
		if err != nil {
			return err
		}
		if !time.Now().Before(command.ExpiresAt) {
			return nil
		}

		// Record the command and enqueue its reply together. A failure rolls back
		// the receipt so RabbitMQ can deliver the command again.
		return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			return provideData(ctx, db.New(tx), command)
		})
	}
}

func provideData(ctx context.Context, queries *db.Queries, cmd wire.Command) error {
	count, err := queries.RecordReportCommand(ctx, db.RecordReportCommandParams{
		RequestID: cmd.RequestID, Attempt: cmd.Attempt,
	})
	if err != nil || count == 0 {
		return err
	}

	rows, err := collectRows(ctx, queries, cmd)
	if err != nil {
		return err
	}
	reply, err := cmd.EncodeReply(wire.Orders, rows)
	if err != nil {
		return err
	}
	return queries.EnqueueReportReply(ctx, db.EnqueueReportReplyParams{RequestID: cmd.RequestID, Payload: reply})
}

func collectRows(ctx context.Context, queries *db.Queries, cmd wire.Command) (any, error) {
	from := pgtype.Timestamptz{Time: cmd.PeriodFrom, Valid: true}
	to := pgtype.Timestamptz{Time: cmd.PeriodTo, Valid: true}
	switch cmd.ReportType {
	case wire.Revenue:
		return revenueRows(ctx, queries, db.ListRevenueReportOrdersParams{PeriodFrom: from, PeriodTo: to})
	case wire.Engineers:
		return engineerRows(ctx, queries, db.ListEngineersReportOrdersParams{PeriodFrom: from, PeriodTo: to})
	case wire.Certificates:
		return certificateRows(ctx, queries, db.ListCertificatesReportOrdersParams{PeriodFrom: from, PeriodTo: to})
	default:
		return nil, fmt.Errorf("unknown report type %q", cmd.ReportType)
	}
}

func revenueRows(ctx context.Context, queries *db.Queries, params db.ListRevenueReportOrdersParams) ([]wire.RevenueRow, error) {
	rows, err := queries.ListRevenueReportOrders(ctx, params)
	result := make([]wire.RevenueRow, 0, len(rows))
	for _, row := range rows {
		result = append(result, wire.RevenueRow{
			OrderID: row.OrderID, PaidAt: row.PaidAt.Time, TotalAmount: row.TotalAmount.StringFixed(2),
		})
	}
	return result, err
}

func engineerRows(ctx context.Context, queries *db.Queries, params db.ListEngineersReportOrdersParams) ([]wire.EngineerOrderRow, error) {
	rows, err := queries.ListEngineersReportOrders(ctx, params)
	result := make([]wire.EngineerOrderRow, 0, len(rows))
	for _, row := range rows {
		ids := row.EngineerIds
		if ids == nil {
			ids = []uuid.UUID{}
		}
		result = append(result, wire.EngineerOrderRow{
			OrderID: row.OrderID, EngineerIDs: ids, CreatedAt: row.CreatedAt.Time,
			PaidAt: nullableTime(row.PaidAt), Status: row.Status, TotalAmount: row.TotalAmount.StringFixed(2),
		})
	}
	return result, err
}

func certificateRows(ctx context.Context, queries *db.Queries, params db.ListCertificatesReportOrdersParams) ([]wire.CertificateRow, error) {
	rows, err := queries.ListCertificatesReportOrders(ctx, params)
	result := make([]wire.CertificateRow, 0, len(rows))
	for _, row := range rows {
		result = append(result, wire.CertificateRow{
			OrderID: row.OrderID, CreatedAt: row.CreatedAt.Time, Status: row.Status, Stage: row.Stage,
			CertificateID: row.CertificateID, CertificateStatus: row.CertificateStatus,
			CertificateCreatedAt: nullableTime(row.CertificateCreatedAt),
		})
	}
	return result, err
}

func nullableTime(value pgtype.Timestamptz) *time.Time {
	if !value.Valid {
		return nil
	}
	return &value.Time
}
