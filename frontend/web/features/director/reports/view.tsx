"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useSession } from "@/common/session/view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { reportsPageSize, useCreateReport, useReports, type ReportType } from "./shared/controller";
import { reportDate, reportLabels, reportPeriod, reportStatuses, reportTypes } from "./shared/labels";
import { defaultPeriod, readReportForm } from "./form";

function CreateReportDialog() {
  const { gateway } = useSession();
  const router = useRouter();
  const create = useCreateReport(gateway);
  const [open, setOpen] = useState(false);
  const [validation, setValidation] = useState<string>();
  const { from, through } = defaultPeriod();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = readReportForm(new FormData(event.currentTarget));
    setValidation(result.error);
    if (!result.body) return;
    create.mutate(result.body, { onSuccess: ({ id }) => {
      setOpen(false);
      router.push(`/director/reports/${id}`);
    } });
  }

  return (
    <Dialog open={open} onOpenChange={(value) => {
      setOpen(value);
      if (value) {
        setValidation(undefined);
        create.reset();
      }
    }}>
      <DialogTrigger asChild><Button>Сформировать отчёт</Button></DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>Сформировать отчёт</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <label className="grid gap-1 text-sm">
            Тип отчёта
            <select name="type" className="h-9 rounded-md border border-input bg-background px-3">
              {reportTypes.map((type) => <option key={type} value={type}>{reportLabels[type]}</option>)}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">С <Input type="date" name="from" defaultValue={from} required /></label>
            <label className="grid gap-1 text-sm">По включительно <Input type="date" name="through" defaultValue={through} required /></label>
          </div>
          {validation && <p role="alert" className="text-sm text-destructive">{validation}</p>}
          {create.isError && <p role="alert" className="text-sm text-destructive">Не удалось создать отчёт. Повторите попытку.</p>}
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Отправляем…" : "Сформировать"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ReportsScreen() {
  const { gateway } = useSession();
  const [type, setType] = useState<ReportType>();
  const [offset, setOffset] = useState(0);
  const reports = useReports(gateway, type, offset);

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Отчёты</h1>
        <CreateReportDialog />
      </header>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1 text-sm">
          Тип отчёта
          <select value={type ?? ""} className="h-9 rounded-md border border-input bg-background px-3" onChange={(event) => {
            setType((event.target.value || undefined) as ReportType | undefined);
            setOffset(0);
          }}>
            <option value="">Все отчёты</option>
            {reportTypes.map((kind) => <option key={kind} value={kind}>{reportLabels[kind]}</option>)}
          </select>
        </label>
        <Button variant="outline" asChild><Link href="/director/reports/staff">Сотрудники</Link></Button>
      </div>
      {reports.isPending && <p role="status">Загружаем отчёты…</p>}
      {reports.isError && <p role="alert" className="text-destructive">Не удалось загрузить отчёты.</p>}
      {reports.data?.length === 0 && <p className="text-muted-foreground">Отчётов на этой странице нет.</p>}
      <ul className="grid gap-3">
        {reports.data?.map((report) => (
          <li key={report.id}>
            <Link href={`/director/reports/${report.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 hover:bg-accent">
              <div>
                <p className="font-medium">{reportLabels[report.type]}</p>
                <p className="text-sm text-muted-foreground">{reportPeriod(report.period_from, report.period_to)}</p>
              </div>
              <div className="text-sm">
                <p className={report.status === "failed" ? "text-destructive" : ""}>{reportStatuses[report.status]}</p>
                <p className="text-muted-foreground">{reportDate(report.created_at)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {(offset > 0 || reports.data?.length === reportsPageSize) && (
        <nav aria-label="Страницы отчётов" className="flex items-center gap-3">
          <Button variant="outline" disabled={offset === 0} onClick={() => setOffset(offset - reportsPageSize)}>Назад</Button>
          <span>Страница {offset / reportsPageSize + 1}</span>
          <Button variant="outline" disabled={reports.data?.length !== reportsPageSize} onClick={() => setOffset(offset + reportsPageSize)}>Далее</Button>
        </nav>
      )}
    </section>
  );
}
