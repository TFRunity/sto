-- +goose Up
-- The command receipt and its reply outbox entry are committed together.
CREATE TABLE processed_report_commands (
    request_id uuid NOT NULL,
    attempt integer NOT NULL CHECK (attempt BETWEEN 1 AND 3),
    PRIMARY KEY (request_id, attempt)
);

CREATE TABLE outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id uuid NOT NULL,
    event_type text NOT NULL CHECK (event_type = 'ReportDataProvided'),
    routing_key text NOT NULL CHECK (routing_key = 'reports.data'),
    payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    published boolean NOT NULL DEFAULT false,
    published_at timestamptz
);

CREATE INDEX idx_outbox_unpublished ON outbox (created_at, id) WHERE NOT published;
