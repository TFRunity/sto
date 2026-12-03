package reportdata

import (
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
)

const (
	Requested = "ReportDataRequested"
	Provided  = "ReportDataProvided"

	CommandsExchange = "reports_commands"
	RepliesExchange  = "reports_replies"
	OrdersQueue      = "orders.reports_commands"
	UsersQueue       = "users.reports_commands"
	ReportsQueue     = "reports.data"

	Orders = "orders"
	Users  = "users"

	Revenue      = "revenue"
	Engineers    = "engineers"
	Certificates = "certificates_orders"
	MaxAttempts  = 3
)

type Command struct {
	RequestID  uuid.UUID `json:"request_id"`
	Attempt    int32     `json:"attempt"`
	ReportType string    `json:"report_type"`
	PeriodFrom time.Time `json:"period_from"`
	PeriodTo   time.Time `json:"period_to"`
	ExpiresAt  time.Time `json:"expires_at"`
}

type Reply struct {
	RequestID  uuid.UUID       `json:"request_id"`
	Attempt    int32           `json:"attempt"`
	ReportType string          `json:"report_type"`
	Source     string          `json:"source"`
	Rows       json.RawMessage `json:"rows"`
}

type RevenueRow struct {
	OrderID     uuid.UUID `json:"order_id"`
	PaidAt      time.Time `json:"paid_at"`
	TotalAmount string    `json:"total_amount"`
}

type EngineerOrderRow struct {
	OrderID     uuid.UUID   `json:"order_id"`
	EngineerIDs []uuid.UUID `json:"engineer_ids"`
	CreatedAt   time.Time   `json:"created_at"`
	PaidAt      *time.Time  `json:"paid_at"`
	Status      string      `json:"status"`
	TotalAmount string      `json:"total_amount"`
}

type EngineerRow struct {
	EngineerID    uuid.UUID `json:"engineer_id"`
	Role          string    `json:"role"`
	WorkStartedAt *string   `json:"work_started_at"`
}

type CertificateRow struct {
	OrderID              uuid.UUID  `json:"order_id"`
	CreatedAt            time.Time  `json:"created_at"`
	Status               string     `json:"status"`
	Stage                string     `json:"stage"`
	CertificateID        *uuid.UUID `json:"certificate_id"`
	CertificateStatus    *string    `json:"certificate_status"`
	CertificateCreatedAt *time.Time `json:"certificate_created_at"`
}

func ExpectedSource(reportType, source string) bool {
	switch reportType {
	case Revenue, Certificates:
		return source == Orders
	case Engineers:
		return source == Orders || source == Users
	default:
		return false
	}
}

func ReadCommand(body []byte, source string) (Command, error) {
	var cmd Command
	if err := json.Unmarshal(body, &cmd); err != nil {
		return cmd, fmt.Errorf("decode report command: %w", err)
	}
	if !validAttempt(cmd.RequestID, cmd.Attempt) || !ExpectedSource(cmd.ReportType, source) ||
		cmd.PeriodFrom.IsZero() || !cmd.PeriodFrom.Before(cmd.PeriodTo) || cmd.ExpiresAt.IsZero() {
		return cmd, errors.New("invalid report command")
	}
	return cmd, nil
}

func ReadReply(body []byte) (Reply, error) {
	var reply Reply
	if err := json.Unmarshal(body, &reply); err != nil {
		return reply, fmt.Errorf("decode report reply: %w", err)
	}
	if !validAttempt(reply.RequestID, reply.Attempt) || !ExpectedSource(reply.ReportType, reply.Source) ||
		len(reply.Rows) == 0 || reply.Rows[0] != '[' {
		return reply, errors.New("invalid report reply")
	}
	return reply, nil
}

func validAttempt(id uuid.UUID, attempt int32) bool {
	return id != uuid.Nil && attempt >= 1 && attempt <= MaxAttempts
}

func (cmd Command) EncodeReply(source string, rows any) ([]byte, error) {
	body, err := json.Marshal(rows)
	if err != nil {
		return nil, fmt.Errorf("encode report rows: %w", err)
	}
	return json.Marshal(Reply{
		RequestID: cmd.RequestID, Attempt: cmd.Attempt, ReportType: cmd.ReportType, Source: source, Rows: body,
	})
}
