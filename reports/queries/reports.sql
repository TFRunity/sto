-- name: CreateReportRequest :one
INSERT INTO report_requests (report_type, period_from, period_to, attempt_timeout_seconds, max_attempts, expires_at)
VALUES (
    sqlc.arg(report_type), sqlc.arg(period_from), sqlc.arg(period_to),
    sqlc.arg(attempt_timeout_seconds), sqlc.arg(max_attempts),
    clock_timestamp() + make_interval(secs => sqlc.arg(attempt_timeout_seconds)::integer)
)
RETURNING *;

-- name: ListReportRequests :many
SELECT * FROM report_requests
WHERE (sqlc.narg(type_filter)::text IS NULL OR report_type = sqlc.narg(type_filter)::text)
ORDER BY created_at DESC, id DESC
LIMIT sqlc.arg(page_size) OFFSET sqlc.arg(page_offset);

-- name: GetReportRequest :one
SELECT * FROM report_requests WHERE id = sqlc.arg(request_id);

-- name: GetReportSnapshot :one
SELECT payload FROM report_snapshots
WHERE request_id = sqlc.arg(request_id) AND report_type = sqlc.arg(report_type);

-- name: ListExpiredReportRequests :many
SELECT * FROM report_requests
WHERE status = 'pending' AND expires_at <= clock_timestamp()
ORDER BY expires_at, id
LIMIT sqlc.arg(batch_size);

-- name: GuardReportReply :execrows
-- Serialize reply and timeout processing on the request row. The caller writes
-- the reply and any resulting snapshot in the same transaction.
UPDATE report_requests
SET attempt = report_requests.attempt
WHERE id = sqlc.arg(request_id) AND status = 'pending'
  AND report_type = sqlc.arg(report_type) AND attempt = sqlc.arg(expected_attempt)
  AND expires_at > clock_timestamp()
  AND (sqlc.arg(source)::text = 'orders' OR (sqlc.arg(source)::text = 'users' AND report_type = 'engineers'));

-- name: SaveReportReply :execrows
INSERT INTO report_source_replies (request_id, report_type, source, rows)
VALUES ($1, $2, $3, $4)
ON CONFLICT (request_id, source) DO NOTHING;

-- name: ListReportReplies :many
SELECT source, rows FROM report_source_replies
WHERE request_id = sqlc.arg(request_id)
ORDER BY source;

-- name: AdvanceReportAttempt :one
-- Existing replies stay available so the repository can enqueue only missing sources.
UPDATE report_requests
SET attempt = attempt + 1,
    expires_at = clock_timestamp() + make_interval(secs => attempt_timeout_seconds)
WHERE id = sqlc.arg(request_id) AND status = 'pending'
  AND attempt = sqlc.arg(expected_attempt) AND expires_at <= clock_timestamp()
  AND attempt < max_attempts
RETURNING *;

-- name: FailExpiredReportRequest :execrows
UPDATE report_requests SET status = 'failed'
WHERE id = sqlc.arg(request_id) AND status = 'pending'
  AND attempt = sqlc.arg(expected_attempt) AND expires_at <= clock_timestamp()
  AND attempt = max_attempts;

-- name: CompleteReportRequest :execrows
-- Run after GuardReportReply in the same transaction. The guard checks the
-- deadline at acceptance. A reply accepted in time may finish after it.
UPDATE report_requests SET status = 'received'
WHERE id = sqlc.arg(request_id) AND status = 'pending'
  AND attempt = sqlc.arg(expected_attempt);

-- name: SaveReportSnapshot :exec
INSERT INTO report_snapshots (request_id, report_type, payload) VALUES ($1, $2, $3);

-- name: EnqueueReportCommand :exec
INSERT INTO outbox (aggregate_id, event_type, routing_key, payload)
VALUES (sqlc.arg(request_id), 'ReportDataRequested', sqlc.arg(routing_key), sqlc.arg(payload));

-- name: ListPendingReportCommands :many
SELECT id, event_type, routing_key, payload FROM outbox
WHERE NOT published
ORDER BY created_at, id
LIMIT sqlc.arg(batch_size);

-- name: MarkReportCommandPublished :execrows
UPDATE outbox SET published = true, published_at = clock_timestamp()
WHERE id = sqlc.arg(message_id) AND NOT published;
