-- include-deleted: исторический состав сотрудников включает удалённых после начала отчётного периода.
-- name: ListReportEngineers :many
SELECT id AS engineer_id, role, work_started_at
FROM users
WHERE role = 'engineer'
    AND (work_started_at IS NULL OR work_started_at < sqlc.arg(period_end_date)::date)
    AND (deleted_at IS NULL OR deleted_at > sqlc.arg(period_from)::timestamptz)
ORDER BY id;

-- name: RecordReportCommand :execrows
INSERT INTO processed_report_commands (request_id, attempt) VALUES ($1, $2)
ON CONFLICT (request_id, attempt) DO NOTHING;

-- name: EnqueueReportReply :exec
INSERT INTO outbox (aggregate_id, event_type, routing_key, payload)
VALUES (sqlc.arg(request_id), 'ReportDataProvided', 'reports.data', sqlc.arg(payload));
