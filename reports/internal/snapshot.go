package internal

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/AlexeBabanov/sto/chassis/reportdata"
	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

type repositorySnapshot struct {
	Type       string                       `json:"type"`
	OrderCount int                          `json:"order_count"`
	Revenue    *revenueSnapshot             `json:"revenue,omitempty"`
	Engineers  *[]engineerStats             `json:"engineers,omitempty"`
	Orders     *[]reportdata.CertificateRow `json:"orders,omitempty"`
}

type revenueSnapshot struct {
	Total string       `json:"total_amount"`
	Days  []revenueDay `json:"days"`
}

type revenueDay struct {
	Date       string `json:"date"`
	OrderCount int    `json:"order_count"`
	Total      string `json:"total_amount"`
}

type savedEngineer struct {
	reportdata.EngineerRow
	Name string `json:"name,omitempty"`
}

type engineerStats struct {
	savedEngineer
	OrderCount int             `json:"order_count"`
	Revenue    string          `json:"total_amount"`
	Orders     []engineerOrder `json:"orders"`
}

type engineerOrder struct {
	OrderID   uuid.UUID  `json:"order_id"`
	CreatedAt time.Time  `json:"created_at"`
	PaidAt    *time.Time `json:"paid_at"`
	Status    string     `json:"status"`
	Revenue   string     `json:"credited_amount"`
}

type reportPeriod struct {
	from time.Time
	to   time.Time
}

func (period reportPeriod) contains(t time.Time) bool {
	return !t.Before(period.from) && t.Before(period.to)
}

func buildSnapshot(kind string, period reportPeriod, replies map[string][]byte) ([]byte, error) {
	result := repositorySnapshot{Type: kind}
	orders := replies[reportdata.Orders]
	var err error
	switch kind {
	case reportdata.Revenue:
		result.Revenue, result.OrderCount, err = summarizeRevenue(orders, period)
	case reportdata.Engineers:
		result.Engineers, result.OrderCount, err = summarizeEngineers(orders, replies[reportdata.Users], period)
	case reportdata.Certificates:
		rows := make([]reportdata.CertificateRow, 0)
		err = json.Unmarshal(orders, &rows)
		result.Orders, result.OrderCount = &rows, len(rows)
	default:
		return nil, fmt.Errorf("unknown report type %q", kind)
	}
	if err != nil {
		return nil, err
	}
	return json.Marshal(result)
}

func summarizeRevenue(data []byte, period reportPeriod) (*revenueSnapshot, int, error) {
	var rows []reportdata.RevenueRow
	if err := json.Unmarshal(data, &rows); err != nil {
		return nil, 0, err
	}
	result := &revenueSnapshot{Days: make([]revenueDay, 0)}
	days := make(map[string]revenueDay)
	totals := make(map[string]decimal.Decimal)
	total := decimal.Zero
	count := 0
	for _, row := range rows {
		if !period.contains(row.PaidAt) {
			continue
		}
		amount, err := decodeAmount(row.TotalAmount)
		if err != nil {
			return nil, 0, err
		}
		day := row.PaidAt.In(period.from.Location()).Format(time.DateOnly)
		stats := days[day]
		stats.Date = day
		stats.OrderCount++
		days[day] = stats
		totals[day] = totals[day].Add(amount)
		total = total.Add(amount)
		count++
	}
	for day, stats := range days {
		stats.Total = totals[day].StringFixed(2)
		result.Days = append(result.Days, stats)
	}
	slices.SortFunc(result.Days, func(a, b revenueDay) int { return strings.Compare(a.Date, b.Date) })
	result.Total = total.StringFixed(2)
	return result, count, nil
}

func summarizeEngineers(ordersJSON, peopleJSON []byte, period reportPeriod) (*[]engineerStats, int, error) {
	var orders []reportdata.EngineerOrderRow
	var people []savedEngineer
	if err := json.Unmarshal(ordersJSON, &orders); err != nil {
		return nil, 0, err
	}
	if err := json.Unmarshal(peopleJSON, &people); err != nil {
		return nil, 0, err
	}
	byID := make(map[uuid.UUID]*engineerStats, len(people))
	totals := make(map[uuid.UUID]decimal.Decimal, len(people))
	for _, person := range people {
		byID[person.EngineerID] = &engineerStats{savedEngineer: person, Orders: make([]engineerOrder, 0)}
	}
	count := 0
	for _, order := range orders {
		applied, err := addEngineerOrder(order, period, byID, totals)
		if err != nil {
			return nil, 0, err
		}
		if applied {
			count++
		}
	}
	result := make([]engineerStats, 0, len(byID))
	for id, stats := range byID {
		stats.Revenue = totals[id].StringFixed(2)
		result = append(result, *stats)
	}
	slices.SortFunc(result, func(a, b engineerStats) int {
		return strings.Compare(a.EngineerID.String(), b.EngineerID.String())
	})
	return &result, count, nil
}

func addEngineerOrder(order reportdata.EngineerOrderRow, period reportPeriod, byID map[uuid.UUID]*engineerStats, totals map[uuid.UUID]decimal.Decimal) (bool, error) {
	if len(order.EngineerIDs) == 0 {
		return false, nil
	}
	paidInPeriod := order.Status == "paid" && order.PaidAt != nil && period.contains(*order.PaidAt)
	if !paidInPeriod && !period.contains(order.CreatedAt) {
		return false, nil
	}
	amount := decimal.Zero
	if paidInPeriod {
		var err error
		amount, err = decodeAmount(order.TotalAmount)
		if err != nil {
			return false, err
		}
	}
	ids := slices.Clone(order.EngineerIDs)
	slices.SortFunc(ids, func(a, b uuid.UUID) int { return strings.Compare(a.String(), b.String()) })
	ids = slices.Compact(ids)
	// Split integral kopecks among all assigned engineers before selecting rows
	// from Users. This prevents a missing directory entry inflating others' revenue.
	quotient, remainder := amount.Shift(2).QuoRem(decimal.NewFromInt(int64(len(ids))), 0)
	for i, id := range ids {
		stats := byID[id]
		if stats == nil {
			stats = &engineerStats{
				savedEngineer: savedEngineer{EngineerRow: reportdata.EngineerRow{EngineerID: id, Role: "engineer"}},
				Orders:        make([]engineerOrder, 0),
			}
			byID[id] = stats
		}
		share := quotient
		if int64(i) < remainder.IntPart() {
			share = share.Add(decimal.NewFromInt(1))
		}
		share = share.Shift(-2)
		stats.OrderCount++
		stats.Orders = append(stats.Orders, engineerOrder{
			OrderID: order.OrderID, CreatedAt: order.CreatedAt, PaidAt: order.PaidAt,
			Status: order.Status, Revenue: share.StringFixed(2),
		})
		totals[id] = totals[id].Add(share)
	}
	return true, nil
}

func decodeAmount(value string) (decimal.Decimal, error) {
	amount, err := decimal.NewFromString(value)
	if err != nil || amount.IsNegative() || !amount.Equal(amount.Round(2)) {
		return decimal.Zero, fmt.Errorf("invalid report row amount")
	}
	return amount, nil
}
