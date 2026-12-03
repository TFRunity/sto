import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@shared/api/schema";
import type { GatewayClient } from "@/lib/api/client";

export type ReportType = components["schemas"]["ReportType"];
type CreateReport = components["schemas"]["CreateReportRequest"];

const reportsKey = ["director", "reports"] as const;
export const reportsPageSize = 20;

export function useReports(gateway: GatewayClient, type?: ReportType, offset = 0) {
  return useQuery({
    queryKey: [...reportsKey, "list", { type, offset }],
    queryFn: async ({ signal }) => {
      const { data } = await gateway.GET("/director/reports", {
        signal,
        params: { query: { type, offset, limit: reportsPageSize } },
      });
      if (!data) throw new Error("Empty reports response");
      return data;
    },
    refetchInterval: (query) =>
      query.state.data?.some(({ status }) => status === "pending") ? 2000 : false,
    retry: false,
  });
}

export function useReport(gateway: GatewayClient, id?: string) {
  return useQuery({
    queryKey: [...reportsKey, "details", id],
    enabled: Boolean(id),
    queryFn: async ({ signal }) => {
      if (!id) throw new Error("Missing report ID");
      const { data } = await gateway.GET("/director/reports/{id}", {
        signal,
        params: { path: { id } },
      });
      if (!data) throw new Error("Empty report response");
      return data;
    },
    refetchInterval: (query) =>
      query.state.data?.request.status === "pending" ? 1500 : false,
    retry: false,
  });
}

export function useCreateReport(gateway: GatewayClient) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateReport) => {
      const { data } = await gateway.POST("/director/reports", { body });
      if (!data) throw new Error("Empty new report response");
      return data;
    },
    onSuccess: () => { void cache.invalidateQueries({ queryKey: reportsKey }); },
  });
}
