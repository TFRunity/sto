-- +goose Up
-- The command receipt and its reply outbox entry are committed together.
CREATE TABLE processed_report_commands (
    request_id uuid NOT NULL,
    attempt integer NOT NULL CHECK (attempt BETWEEN 1 AND 3),
    PRIMARY KEY (request_id, attempt)
);

-- Existing saga entries retain their current route. Reports replies specify theirs.
ALTER TABLE outbox ADD COLUMN routing_key text;
