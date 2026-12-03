package internal

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/AlexeBabanov/sto/reports/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
)

type repository struct {
	pool     *pgxpool.Pool
	queries  *db.Queries
	location *time.Location
}

func (repo repository) create(ctx context.Context, kind string, period reportPeriod) (db.ReportRequest, error) {
	var request db.ReportRequest
	err := pgx.BeginFunc(ctx, repo.pool, func(tx pgx.Tx) error {
		queries := repo.queries.WithTx(tx)
		var err error
		request, err = queries.CreateReportRequest(ctx, db.CreateReportRequestParams{
			ReportType: kind, PeriodFrom: timestamp(period.from), PeriodTo: timestamp(period.to),
			AttemptTimeoutSeconds: 30, MaxAttempts: reportdata.MaxAttempts,
		})
		if err != nil {
			return err
		}
		return repo.enqueueMissing(ctx, queries, request, nil)
	})
	return request, err
}

func (repo repository) accept(ctx context.Context, reply reportdata.Reply) error {
	return pgx.BeginFunc(ctx, repo.pool, func(tx pgx.Tx) error {
		queries := repo.queries.WithTx(tx)
		// The guarded UPDATE locks the request before the insert and serializes
		// it with other replies and the timeout worker. Late deliveries are safe to ack.
		guarded, err := queries.GuardReportReply(ctx, db.GuardReportReplyParams{
			RequestID: reply.RequestID, ReportType: reply.ReportType,
			ExpectedAttempt: reply.Attempt, Source: reply.Source,
		})
		if err != nil || guarded == 0 {
			return err
		}
		inserted, err := queries.SaveReportReply(ctx, db.SaveReportReplyParams{
			RequestID: reply.RequestID, ReportType: reply.ReportType, Source: reply.Source, Rows: reply.Rows,
		})
		if err != nil || inserted == 0 {
			return err
		}
		return repo.completeIfReady(ctx, queries, reply)
	})
}

func (repo repository) completeIfReady(ctx context.Context, queries *db.Queries, reply reportdata.Reply) error {
	replies, err := readReplies(ctx, queries, reply.RequestID)
	if err != nil {
		return err
	}
	if missingSources(reply.ReportType, replies) != nil {
		return nil
	}
	request, err := queries.GetReportRequest(ctx, reply.RequestID)
	if err != nil {
		return err
	}
	snapshot, err := buildSnapshot(reply.ReportType, repo.period(request), replies)
	if err != nil {
		return fmt.Errorf("build report snapshot: %w", err)
	}
	completed, err := queries.CompleteReportRequest(ctx, db.CompleteReportRequestParams{
		RequestID: reply.RequestID, ExpectedAttempt: reply.Attempt,
	})
	if err != nil || completed == 0 {
		return err
	}
	return queries.SaveReportSnapshot(ctx, db.SaveReportSnapshotParams{
		RequestID: reply.RequestID, ReportType: reply.ReportType, Payload: snapshot,
	})
}

func (repo repository) RunDeadlines(ctx context.Context, logger *slog.Logger) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			repo.processExpired(ctx, logger)
		}
	}
}

func (repo repository) processExpired(ctx context.Context, logger *slog.Logger) {
	rows, err := repo.queries.ListExpiredReportRequests(ctx, 50)
	if err != nil {
		if ctx.Err() == nil {
			logger.WarnContext(ctx, "list expired reports", "err", err)
		}
		return
	}
	for _, request := range rows {
		if err := repo.retryExpired(ctx, request); err != nil && ctx.Err() == nil {
			logger.WarnContext(ctx, "process expired report", "request_id", request.ID, "err", err)
		}
	}
}

func (repo repository) retryExpired(ctx context.Context, request db.ReportRequest) error {
	if request.Attempt == request.MaxAttempts {
		_, err := repo.queries.FailExpiredReportRequest(ctx, db.FailExpiredReportRequestParams{
			RequestID: request.ID, ExpectedAttempt: request.Attempt,
		})
		return err
	}
	return pgx.BeginFunc(ctx, repo.pool, func(tx pgx.Tx) error {
		queries := repo.queries.WithTx(tx)
		next, err := queries.AdvanceReportAttempt(ctx, db.AdvanceReportAttemptParams{
			RequestID: request.ID, ExpectedAttempt: request.Attempt,
		})
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		// Accepted replies remain valid across attempts. Only missing sources
		// receive a new command, carrying the new attempt number and deadline.
		replies, err := readReplies(ctx, queries, request.ID)
		if err != nil {
			return err
		}
		return repo.enqueueMissing(ctx, queries, next, replies)
	})
}

func (repo repository) enqueueMissing(ctx context.Context, queries *db.Queries, request db.ReportRequest, replies map[string][]byte) error {
	period := repo.period(request)
	payload, err := json.Marshal(reportdata.Command{
		RequestID: request.ID, Attempt: request.Attempt, ReportType: request.ReportType,
		PeriodFrom: period.from, PeriodTo: period.to, ExpiresAt: request.ExpiresAt.Time.UTC(),
	})
	if err != nil {
		return err
	}
	for _, key := range missingSources(request.ReportType, replies) {
		if err := queries.EnqueueReportCommand(ctx, db.EnqueueReportCommandParams{
			RequestID: request.ID, RoutingKey: key, Payload: payload,
		}); err != nil {
			return err
		}
	}
	return nil
}

func (repo repository) period(request db.ReportRequest) reportPeriod {
	return reportPeriod{request.PeriodFrom.Time.In(repo.location), request.PeriodTo.Time.In(repo.location)}
}

func timestamp(value time.Time) pgtype.Timestamptz {
	return pgtype.Timestamptz{Time: value, Valid: true}
}

func missingSources(kind string, replies map[string][]byte) []string {
	var keys []string
	if replies[reportdata.Orders] == nil {
		keys = append(keys, reportdata.OrdersQueue)
	}
	if kind == reportdata.Engineers && replies[reportdata.Users] == nil {
		keys = append(keys, reportdata.UsersQueue)
	}
	return keys
}

func readReplies(ctx context.Context, queries *db.Queries, id uuid.UUID) (map[string][]byte, error) {
	rows, err := queries.ListReportReplies(ctx, id)
	if err != nil {
		return nil, err
	}
	replies := make(map[string][]byte, len(rows))
	for _, row := range rows {
		replies[row.Source] = row.Rows
	}
	return replies, nil
}
