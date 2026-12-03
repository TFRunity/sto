import { formatCalendarDate } from "@/common/utils/date";
import type { ReportType } from "./controller";

export const reportLabels = {
  revenue: "Выручка за период",
  engineers: "По сотрудникам",
  certificates_orders: "Справки и заказы",
} satisfies Record<ReportType, string>;

export const reportTypes = Object.keys(reportLabels) as ReportType[];

export const reportStatuses = {
  pending: "Формируется",
  received: "Готов",
  failed: "Не сформирован",
};

export const moscow = "Europe/Moscow";

export function calendarDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "UTC" }).format(date);
}

export function reportDate(value: string) {
  return calendarDate(formatCalendarDate(new Date(value), moscow));
}

export function stepDate(value: string, days: number) {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function reportPeriod(from: string, to: string) {
  return `${calendarDate(from)} — ${calendarDate(stepDate(to, -1))}`;
}

export function monthPeriod(month: string) {
  const from = `${month}-01`;
  const to = new Date(`${from}T00:00:00Z`);
  to.setUTCMonth(to.getUTCMonth() + 1);
  return { period_from: from, period_to: to.toISOString().slice(0, 10) };
}

export function currentMonth() {
  return formatCalendarDate(new Date(), moscow).slice(0, 7);
}
