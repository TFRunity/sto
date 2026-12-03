import { currentMonth, monthPeriod, reportTypes, stepDate } from "./shared/labels";
import type { ReportType } from "./shared/controller";

export function defaultPeriod() {
  const { period_from, period_to } = monthPeriod(currentMonth());
  return { from: period_from, through: stepDate(period_to, -1) };
}

export function readReportForm(form: FormData) {
  const type = String(form.get("type") ?? "") as ReportType;
  const from = String(form.get("from") ?? "");
  const through = String(form.get("through") ?? "");
  const calendarDay = /^[1-9]\d{3}-\d{2}-\d{2}$/;
  if (!reportTypes.includes(type) || !calendarDay.test(from) || !calendarDay.test(through) ||
      through < from || through === "9999-12-31") {
    return { error: "Выберите тип отчёта и корректный период." } as const;
  }
  return {
    body: { type, period_from: from, period_to: stepDate(through, 1) },
  } as const;
}
