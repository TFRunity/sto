"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useSession } from "@/common/session/view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCreateReport, useReport, useReports } from "../shared/controller";
import { currentMonth, monthPeriod } from "../shared/labels";
import { EngineerCards, ReportProgress } from "../shared/view";
import { isReportMonth } from "./form";

export function ReportStaffScreen() {
  const { gateway } = useSession();
  const [month, setMonth] = useState(currentMonth);
  const [requested, setRequested] = useState<{ month: string; id: string }>();
  const history = useReports(gateway, "engineers");
  const create = useCreateReport(gateway);
  const validMonth = isReportMonth(month);
  const period = validMonth ? monthPeriod(month) : undefined;
  const latest = history.data?.find((item) =>
    period && item.period_from === period.period_from && item.period_to === period.period_to
  );
  const report = useReport(gateway, requested?.month === month ? requested.id : latest?.id);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!period) return;
    create.mutate({ type: "engineers", ...period }, {
      onSuccess: ({ id }) => setRequested({ month, id }),
    });
  }

  return (
    <section className="space-y-5">
      <Link href="/director/reports" className="text-sm underline underline-offset-4">К отчётам</Link>
      <h1 className="text-2xl font-semibold">Сотрудники</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
        <label className="grid gap-1 text-sm">
          Месяц
          <Input type="month" value={month} onChange={(event) => {
            setMonth(event.target.value);
            create.reset();
          }} />
        </label>
        <Button type="submit" disabled={!validMonth || create.isPending || report.data?.request.status === "pending"}>
          {report.data?.snapshot ? "Обновить статистику" : "Сформировать отчёт"}
        </Button>
      </form>
      {create.isError && <p role="alert" className="text-destructive">Не удалось сформировать отчёт.</p>}
      {history.isError && <p role="alert" className="text-destructive">Не удалось загрузить историю отчётов.</p>}
      {report.isError && <p role="alert" className="text-destructive">Не удалось загрузить статистику.</p>}
      {report.data && <ReportProgress status={report.data.request.status} />}
      {report.data?.snapshot?.engineers && <EngineerCards engineers={report.data.snapshot.engineers} />}
      {validMonth && !latest && history.isSuccess && !report.data && !create.isPending &&
        <p className="text-muted-foreground">За выбранный месяц отчёт можно сформировать на этой странице.</p>}
    </section>
  );
}
