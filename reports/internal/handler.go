package internal

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/AlexeBabanov/sto/chassis/httpx"
	"github.com/AlexeBabanov/sto/reports/internal/api"
	"github.com/AlexeBabanov/sto/reports/internal/db"
	"github.com/jackc/pgx/v5"
	openapi "github.com/oapi-codegen/runtime/types"
)

func (svc *Service) HTTPHandler() (http.Handler, error) {
	spec, err := api.GetSwagger()
	if err != nil {
		return nil, fmt.Errorf("load Reports OpenAPI: %w", err)
	}
	strict := api.NewStrictHandlerWithOptions(svc, nil, api.StrictHTTPServerOptions(httpx.NewStrictErrors(svc.logger)))
	routes := api.HandlerWithOptions(strict, api.StdHTTPServerOptions{
		ErrorHandlerFunc: httpx.StrictRequestErrorHandler(svc.logger),
	})
	director := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		identity, _ := httpx.IdentityFromContext(r.Context())
		if identity.Role != "director" {
			httpx.WriteError(w, svc.logger, &httpx.Error{
				Status: http.StatusForbidden, Code: "forbidden", Message: "director role required",
			})
			return
		}
		routes.ServeHTTP(w, r)
	})
	return httpx.RequireIdentity(httpx.Validator(spec, svc.logger)(director), svc.logger), nil
}

func (svc *Service) CreateReport(ctx context.Context, req api.CreateReportRequestObject) (api.CreateReportResponseObject, error) {
	period := reportPeriod{
		from: localMidnight(req.Body.PeriodFrom.Time, svc.repo.location),
		to:   localMidnight(req.Body.PeriodTo.Time, svc.repo.location),
	}
	if !period.from.Before(period.to) {
		return nil, &httpx.Error{
			Status: http.StatusBadRequest, Code: "validation_failed", Message: "invalid report period",
			Fields: map[string]string{"period_to": "must_be_after_period_from"},
		}
	}
	row, err := svc.repo.create(ctx, string(req.Body.Type), period)
	if err != nil {
		return nil, err
	}
	return api.CreateReport202JSONResponse(svc.request(row)), nil
}

func (svc *Service) ListReports(ctx context.Context, req api.ListReportsRequestObject) (api.ListReportsResponseObject, error) {
	params := db.ListReportRequestsParams{PageSize: 20}
	if req.Params.Limit != nil {
		params.PageSize = int32(*req.Params.Limit)
	}
	if req.Params.Offset != nil {
		params.PageOffset = int32(*req.Params.Offset)
	}
	if req.Params.Type != nil {
		kind := string(*req.Params.Type)
		params.TypeFilter = &kind
	}
	rows, err := svc.repo.queries.ListReportRequests(ctx, params)
	if err != nil {
		return nil, err
	}
	result := make(api.ListReports200JSONResponse, 0, len(rows))
	for _, row := range rows {
		result = append(result, svc.request(row))
	}
	return result, nil
}

func (svc *Service) GetReport(ctx context.Context, req api.GetReportRequestObject) (api.GetReportResponseObject, error) {
	row, err := svc.repo.queries.GetReportRequest(ctx, req.Id)
	if errors.Is(err, pgx.ErrNoRows) {
		return api.GetReport404JSONResponse{Error: api.ErrorBody{
			Code: "report_not_found", Message: "report not found",
		}}, nil
	}
	if err != nil {
		return nil, err
	}
	result := api.GetReport200JSONResponse{Request: svc.request(row)}
	if result.Request.Status != api.Received {
		return result, nil
	}
	data, err := svc.repo.queries.GetReportSnapshot(ctx, db.GetReportSnapshotParams{
		RequestID: row.ID, ReportType: row.ReportType,
	})
	if err != nil {
		return nil, err
	}
	var snapshot api.ReportSnapshot
	if err := json.Unmarshal(data, &snapshot); err != nil {
		return nil, fmt.Errorf("decode report snapshot: %w", err)
	}
	result.Snapshot = &snapshot
	return result, nil
}

func (svc *Service) request(row db.ReportRequest) api.ReportRequest {
	period := svc.repo.period(row)
	return api.ReportRequest{
		Id: row.ID, Type: api.ReportType(row.ReportType), Status: api.ReportRequestStatus(row.Status),
		CreatedAt: row.CreatedAt.Time, PeriodFrom: openapi.Date{Time: period.from}, PeriodTo: openapi.Date{Time: period.to},
	}
}

func localMidnight(date time.Time, location *time.Location) time.Time {
	y, m, d := date.Date()
	return time.Date(y, m, d, 0, 0, 0, 0, location)
}
