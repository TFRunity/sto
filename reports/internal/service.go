package internal

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"time"

	"github.com/AlexeBabanov/sto/chassis/httpx"
	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/AlexeBabanov/sto/reports/internal/db"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Service struct {
	repo   repository
	users  url.URL
	http   *http.Client
	logger *slog.Logger
}

func New(pool *pgxpool.Pool, users url.URL, location *time.Location, logger *slog.Logger) *Service {
	return &Service{
		repo:  repository{pool: pool, queries: db.New(pool), location: location},
		users: users, http: &http.Client{Timeout: 3 * time.Second}, logger: logger,
	}
}

func (svc *Service) HandleReply(ctx context.Context, event string, body []byte) error {
	if event != reportdata.Provided {
		return fmt.Errorf("unexpected Reports reply event %q", event)
	}
	reply, err := reportdata.ReadReply(body)
	if err != nil {
		return err
	}
	if reply.Source == reportdata.Users {
		// Resolve names outside the transaction and keep them only in Reports.
		// The SQL guard is authoritative if the attempt expires during lookup.
		reply.Rows, err = svc.withNames(ctx, reply.Rows)
		if err != nil {
			return err
		}
	}
	return svc.repo.accept(ctx, reply)
}

func (svc *Service) RunDeadlines(ctx context.Context) {
	svc.repo.RunDeadlines(ctx, svc.logger)
}

type personName struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

func (svc *Service) withNames(ctx context.Context, payload []byte) ([]byte, error) {
	var people []savedEngineer
	if err := json.Unmarshal(payload, &people); err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, 0, len(people))
	for _, row := range people {
		ids = append(ids, row.EngineerID)
	}
	names, err := svc.engineerNames(ctx, ids)
	if err != nil {
		return nil, err
	}
	for i := range people {
		people[i].Name = names[people[i].EngineerID]
	}
	return json.Marshal(people)
}

func (svc *Service) engineerNames(ctx context.Context, ids []uuid.UUID) (map[uuid.UUID]string, error) {
	names := make(map[uuid.UUID]string, len(ids))
	for batch := range slices.Chunk(ids, 50) {
		params := make(url.Values)
		for _, id := range batch {
			params.Add("ids", id.String())
		}
		rows, _, err := httpx.GetJSON[[]personName](ctx, svc.http, svc.users, "/users", params)
		if err != nil {
			return nil, err
		}
		for _, row := range rows {
			names[row.ID] = row.Name
		}
	}
	return names, nil
}
