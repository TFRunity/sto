// Package outbox persists events in the same transaction as domain changes.
package outbox

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/AlexeBabanov/sto/chassis/rabbit"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type DBTX interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

// Add uses the transaction supplied by the caller.
func Add(ctx context.Context, tx DBTX, aggregateID uuid.UUID, event string, payload any) error {
	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode outbox payload: %w", err)
	}
	_, err = tx.Exec(ctx, `INSERT INTO outbox (id, aggregate_id, event_type, payload) VALUES ($1, $2, $3, $4)`,
		uuid.New(), aggregateID, event, body)
	if err != nil {
		return fmt.Errorf("insert outbox event: %w", err)
	}
	return nil
}

type message struct {
	ID         uuid.UUID
	EventType  string `db:"event_type"`
	Payload    []byte
	RoutingKey *string `db:"routing_key"`
}

// RunRoutedRabbit uses routing_key to publish through a second exchange.
// Rows with a NULL routing_key still use the service's original route.
func RunRoutedRabbit(ctx context.Context, pool *pgxpool.Pool, brokerURL string, route rabbit.Route, exchange string, handle rabbit.Handler, logger *slog.Logger) error {
	return runRabbit(ctx, pool, brokerURL, route, exchange, handle, logger)
}

// RunRabbit connects the service's message handler and database outbox to RabbitMQ.
func RunRabbit(ctx context.Context, pool *pgxpool.Pool, brokerURL string, route rabbit.Route, handle rabbit.Handler, logger *slog.Logger) error {
	return runRabbit(ctx, pool, brokerURL, route, "", handle, logger)
}

func runRabbit(ctx context.Context, pool *pgxpool.Pool, brokerURL string, route rabbit.Route, exchange string, handle rabbit.Handler, logger *slog.Logger) error {
	return rabbit.Run(ctx, brokerURL, route, handle, func(ctx context.Context, publisher *rabbit.Publisher) {
		run(ctx, pool, publisher, exchange, logger)
	}, logger)
}

// Each service has one worker. A failed mark can lead to redelivery.
func run(ctx context.Context, pool *pgxpool.Pool, publisher *rabbit.Publisher, exchange string, logger *slog.Logger) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if err := publishBatch(ctx, pool, publisher, exchange); err != nil && ctx.Err() == nil {
				logger.WarnContext(ctx, "outbox publish failed", "err", err)
			}
		}
	}
}

func publishBatch(ctx context.Context, pool *pgxpool.Pool, publisher *rabbit.Publisher, exchange string) error {
	if exchange == "" {
		return publishPending(ctx, pool, publisher, "", `SELECT id, event_type, payload, NULL::text AS routing_key
			FROM outbox WHERE NOT published ORDER BY created_at, id LIMIT 20`)
	}
	// Give saga messages their own batch so a backlog or broken Reports binding
	// cannot keep payment commands out of the publisher's next batch.
	defaultErr := publishPending(ctx, pool, publisher, exchange, `SELECT id, event_type, payload, routing_key
		FROM outbox WHERE NOT published AND routing_key IS NULL ORDER BY created_at, id LIMIT 20`)
	routedErr := publishPending(ctx, pool, publisher, exchange, `SELECT id, event_type, payload, routing_key
		FROM outbox WHERE NOT published AND routing_key IS NOT NULL ORDER BY created_at, id LIMIT 20`)
	return errors.Join(defaultErr, routedErr)
}

func publishPending(ctx context.Context, pool *pgxpool.Pool, publisher *rabbit.Publisher, exchange, query string) error {
	rows, err := pool.Query(ctx, query)
	if err != nil {
		return err
	}
	pending, err := pgx.CollectRows(rows, pgx.RowToStructByName[message])
	if err != nil {
		return err
	}
	for _, msg := range pending {
		if err := publishMessage(ctx, publisher, exchange, msg); err != nil {
			return fmt.Errorf("publish %s: %w", msg.ID, err)
		}
		if _, err := pool.Exec(ctx, `UPDATE outbox SET published = true, published_at = now() WHERE id = $1 AND NOT published`, msg.ID); err != nil {
			return fmt.Errorf("mark %s published: %w", msg.ID, err)
		}
	}
	return nil
}

func publishMessage(ctx context.Context, publisher *rabbit.Publisher, exchange string, msg message) error {
	if msg.RoutingKey != nil {
		return publisher.PublishTo(ctx, exchange, *msg.RoutingKey, msg.ID.String(), msg.EventType, msg.Payload)
	}
	return publisher.Publish(ctx, msg.ID.String(), msg.EventType, msg.Payload)
}
