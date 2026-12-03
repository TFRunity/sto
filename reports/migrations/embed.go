package migrations

import "embed"

// FS содержит SQL-миграции Reports.
//
//go:embed *.sql
var FS embed.FS
