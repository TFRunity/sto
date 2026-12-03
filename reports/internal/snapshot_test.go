package internal

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/google/uuid"
)

func TestRevenueUsesMoscowCalendarAndExclusiveEnd(t *testing.T) {
	moscow := time.FixedZone("MSK", 3*60*60)
	period := reportPeriod{
		from: time.Date(2026, 12, 1, 0, 0, 0, 0, moscow),
		to:   time.Date(2026, 12, 2, 0, 0, 0, 0, moscow),
	}
	payload := []byte(`[
		{"paid_at":"2026-11-30T21:00:00Z","total_amount":"12.34"},
		{"paid_at":"2026-12-01T21:00:00Z","total_amount":"99.99"}
	]`)
	result, count, err := summarizeRevenue(payload, period)
	if err != nil {
		t.Fatal(err)
	}
	if count != 1 || result.Total != "12.34" || len(result.Days) != 1 || result.Days[0].Date != "2026-12-01" {
		t.Fatalf("unexpected revenue result: count=%d, result=%+v", count, result)
	}
}

func TestEngineerRevenueKeepsEveryKopeck(t *testing.T) {
	period := reportPeriod{
		from: time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC),
		to:   time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC),
	}
	ids := []uuid.UUID{
		uuid.MustParse("00000000-0000-4000-8000-000000000003"),
		uuid.MustParse("00000000-0000-4000-8000-000000000001"),
		uuid.MustParse("00000000-0000-4000-8000-000000000002"),
	}
	paidAt := period.from
	rows, err := json.Marshal([]reportdata.EngineerOrderRow{{
		OrderID: uuid.New(), EngineerIDs: ids, CreatedAt: period.from.AddDate(0, -1, 0),
		PaidAt: &paidAt, Status: "paid", TotalAmount: "100.00",
	}})
	if err != nil {
		t.Fatal(err)
	}
	result, count, err := summarizeEngineers(rows, []byte(`[]`), period)
	if err != nil {
		t.Fatal(err)
	}
	engineers := *result
	if count != 1 || len(engineers) != 3 {
		t.Fatalf("unexpected order or engineer count: %d, %d", count, len(engineers))
	}
	for i, want := range []string{"33.34", "33.33", "33.33"} {
		if engineers[i].Revenue != want || engineers[i].OrderCount != 1 {
			t.Fatalf("engineer %d = %+v, want one order and %s", i, engineers[i], want)
		}
	}
}
