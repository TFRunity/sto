"use client";

import Link from "next/link";
import { useSession } from "@/common/session/view";
import { GatewayError } from "@/lib/api/client";
import { useReport } from "../shared/controller";
import { reportDate, reportLabels, reportPeriod } from "../shared/labels";
import { ReportProgress, ReportSnapshot } from "../shared/view";

export function ReportDetailsScreen({ id }: { id: string }) {
  const { gateway } = useSession();
  const report = useReport(gateway, id);
  const request = report.data?.request;
  const snapshot = report.data?.snapshot;
  const notFound = report.error instanceof GatewayError && report.error.status === 404;

  return (
    <section className="space-y-5">
      <Link href="/director/reports" className="text-sm underline underline-offset-4">К отчётам</Link>
      {report.isPending && <p role="status">Загружаем отчёт…</p>}
      {report.isError && <p role="alert" className="text-destructive">{notFound ? "Отчёт не найден." : "Не удалось загрузить отчёт."}</p>}
      {request && (
        <>
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold">{reportLabels[request.type]}</h1>
            <p>{reportPeriod(request.period_from, request.period_to)}</p>
            <p className="text-sm text-muted-foreground">Запрошен {reportDate(request.created_at)}</p>
          </header>
          <ReportProgress status={request.status} />
          {snapshot && <ReportSnapshot snapshot={snapshot} />}
        </>
      )}
    </section>
  );
}
