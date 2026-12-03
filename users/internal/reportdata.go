package internal

import (
	"context"
	"fmt"
	"time"

	"github.com/AlexeBabanov/sto/chassis/rabbit"
	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/AlexeBabanov/sto/users/internal/db"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

func NewReportHandler(pool *pgxpool.Pool) rabbit.Handler {
	return func(ctx context.Context, event string, body []byte) error {
		if event != reportdata.Requested {
			return fmt.Errorf("unexpected Users report event %q", event)
		}
		command, err := reportdata.ReadCommand(body, reportdata.Users)
		if err != nil {
			return err
		}
		if !time.Now().Before(command.ExpiresAt) {
			return nil
		}

		// Ack follows the commit, which records both command receipt and reply.
		return pgx.BeginFunc(ctx, pool, func(tx pgx.Tx) error {
			return provideReportEngineers(ctx, db.New(tx), command)
		})
	}
}

func provideReportEngineers(ctx context.Context, queries *db.Queries, cmd reportdata.Command) error {
	count, err := queries.RecordReportCommand(ctx, db.RecordReportCommandParams{
		RequestID: cmd.RequestID, Attempt: cmd.Attempt,
	})
	if err != nil || count == 0 {
		return err
	}
	// The date comes from the original calendar offset carried by the command.
	year, month, day := cmd.PeriodTo.Date()
	rows, err := queries.ListReportEngineers(ctx, db.ListReportEngineersParams{
		PeriodFrom:    cmd.PeriodFrom,
		PeriodEndDate: pgtype.Date{Time: time.Date(year, month, day, 0, 0, 0, 0, time.UTC), Valid: true},
	})
	if err != nil {
		return err
	}

	result := make([]reportdata.EngineerRow, 0, len(rows))
	for _, row := range rows {
		data := reportdata.EngineerRow{EngineerID: row.EngineerID, Role: row.Role}
		if row.WorkStartedAt != nil {
			date := row.WorkStartedAt.Format(time.DateOnly)
			data.WorkStartedAt = &date
		}
		result = append(result, data)
	}
	reply, err := cmd.EncodeReply(reportdata.Users, result)
	if err != nil {
		return err
	}
	return queries.EnqueueReportReply(ctx, db.EnqueueReportReplyParams{RequestID: cmd.RequestID, Payload: reply})
}
