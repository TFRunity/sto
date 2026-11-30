-- +goose Up
CREATE TABLE report_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    report_type text NOT NULL CHECK (report_type IN ('revenue', 'engineers', 'certificates_orders')),
    period_from timestamptz NOT NULL,
    period_to timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'received', 'failed')),
    attempt integer NOT NULL DEFAULT 1,
    max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 3),
    attempt_timeout_seconds integer NOT NULL DEFAULT 30 CHECK (attempt_timeout_seconds > 0),
    expires_at timestamptz NOT NULL,
    UNIQUE (id, report_type),
    CHECK (period_from < period_to),
    CHECK (attempt BETWEEN 1 AND max_attempts)
);

CREATE INDEX idx_report_requests_pending
    ON report_requests (expires_at, id) WHERE status = 'pending';
CREATE INDEX idx_report_requests_history ON report_requests (created_at DESC, id DESC);

CREATE TABLE report_source_replies (
    request_id uuid NOT NULL,
    report_type text NOT NULL,
    source text NOT NULL CHECK (source IN ('orders', 'users')),
    rows jsonb NOT NULL CHECK (jsonb_typeof(rows) = 'array'),
    PRIMARY KEY (request_id, source),
    FOREIGN KEY (request_id, report_type) REFERENCES report_requests (id, report_type),
    CHECK (source = 'orders' OR report_type = 'engineers')
);

CREATE TABLE report_snapshots (
    request_id uuid NOT NULL,
    report_type text NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    PRIMARY KEY (request_id, report_type),
    FOREIGN KEY (request_id, report_type) REFERENCES report_requests (id, report_type)
) PARTITION BY LIST (report_type);

CREATE TABLE reports_revenue PARTITION OF report_snapshots FOR VALUES IN ('revenue');
CREATE TABLE reports_engineers PARTITION OF report_snapshots FOR VALUES IN ('engineers');
CREATE TABLE reports_certificates_orders PARTITION OF report_snapshots FOR VALUES IN ('certificates_orders');

CREATE TABLE outbox (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_id uuid NOT NULL REFERENCES report_requests (id),
    event_type text NOT NULL CHECK (event_type = 'ReportDataRequested'),
    routing_key text NOT NULL CHECK (routing_key IN ('orders.reports_commands', 'users.reports_commands')),
    payload jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    published boolean NOT NULL DEFAULT false,
    published_at timestamptz
);

CREATE INDEX idx_outbox_unpublished ON outbox (created_at, id) WHERE NOT published;
