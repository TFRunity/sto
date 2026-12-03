"use client";

import Link from "next/link";
import type { components } from "@shared/api/schema";
import { formatRubles } from "@shared/money/utils";
import { orderStageLabels, orderStatusLabels } from "@shared/orders/labels";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { calendarDate, reportDate } from "./labels";

type Snapshot = components["schemas"]["ReportSnapshot"];
type Engineer = components["schemas"]["EngineerReportRow"];

function label(labels: Partial<Record<string, string>>, value: string) {
  return Object.hasOwn(labels, value) ? labels[value] : value;
}

function OrderLink({ id }: { id: string }) {
  return <Link className="underline underline-offset-4" href={`/director/orders/${id}`}>{id.slice(0, 8)}</Link>;
}

export function ReportProgress({ status }: { status: components["schemas"]["ReportRequest"]["status"] }) {
  if (status === "pending") return <p role="status">Отчёт формируется…</p>;
  if (status === "failed") return <p role="alert" className="text-destructive">Отчёт не сформирован.</p>;
  return null;
}

function RevenueTable({ revenue }: { revenue: NonNullable<Snapshot["revenue"]> }) {
  return (
    <>
      <p className="text-2xl font-semibold">{formatRubles(revenue.total_amount)}</p>
      {revenue.days.length === 0 ? <p>За период нет оплаченных заказов.</p> : (
        <Table aria-label="Выручка по дням">
          <TableHeader><TableRow><TableHead>Дата</TableHead><TableHead>Заказы</TableHead><TableHead>Выручка</TableHead></TableRow></TableHeader>
          <TableBody>{revenue.days.map((row) => (
            <TableRow key={row.date}>
              <TableCell>{calendarDate(row.date)}</TableCell><TableCell>{row.order_count}</TableCell><TableCell>{formatRubles(row.total_amount)}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      )}
    </>
  );
}

function CertificatesTable({ orders }: { orders: NonNullable<Snapshot["orders"]> }) {
  const certificateStatus = { pending: "Формируется", completed: "Готова", failed: "Не сформирована" };
  if (orders.length === 0) return <p>За период нет заказов и справок.</p>;
  return (
    <Table aria-label="Справки и заказы">
      <TableHeader><TableRow>
        <TableHead>Заказ</TableHead><TableHead>Дата заказа</TableHead><TableHead>Статус</TableHead><TableHead>Этап</TableHead>
        <TableHead>Справка</TableHead><TableHead>Статус справки</TableHead><TableHead>Дата справки</TableHead>
      </TableRow></TableHeader>
      <TableBody>{orders.map((order) => (
        <TableRow key={order.order_id}>
          <TableCell><OrderLink id={order.order_id} /></TableCell>
          <TableCell>{reportDate(order.created_at)}</TableCell>
          <TableCell>{label(orderStatusLabels, order.status)}</TableCell>
          <TableCell>{label(orderStageLabels, order.stage)}</TableCell>
          <TableCell>{order.certificate_id?.slice(0, 8) ?? "—"}</TableCell>
          <TableCell>{order.certificate_status ? label(certificateStatus, order.certificate_status) : "—"}</TableCell>
          <TableCell>{order.certificate_created_at ? reportDate(order.certificate_created_at) : "—"}</TableCell>
        </TableRow>
      ))}</TableBody>
    </Table>
  );
}

function EngineerOrders({ orders }: { orders: Engineer["orders"] }) {
  if (orders.length === 0) return <p className="p-3 text-sm text-muted-foreground">За период заказов нет.</p>;
  return (
    <Table aria-label="Заказы сотрудника">
      <TableHeader><TableRow><TableHead>Заказ</TableHead><TableHead>Дата заказа</TableHead><TableHead>Статус</TableHead><TableHead>Выручка сотрудника</TableHead></TableRow></TableHeader>
      <TableBody>{orders.map((order) => (
        <TableRow key={order.order_id}>
          <TableCell><OrderLink id={order.order_id} /></TableCell>
          <TableCell>{reportDate(order.created_at)}</TableCell>
          <TableCell>{label(orderStatusLabels, order.status)}</TableCell>
          <TableCell>{formatRubles(order.credited_amount)}</TableCell>
        </TableRow>
      ))}</TableBody>
    </Table>
  );
}

export function EngineerCards({ engineers }: { engineers: Engineer[] }) {
  if (engineers.length === 0) return <p>За этот период сотрудников нет.</p>;
  return (
    <ul className="space-y-3">
      {engineers.map((row) => (
        <li key={row.engineer_id}>
          <details className="rounded-lg border bg-card">
            <summary className="cursor-pointer p-4">
              <span className="ml-1 inline-flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="font-medium">{row.name || `Инженер ${row.engineer_id.slice(0, 8)}`}</span>
                <span className="text-sm text-muted-foreground">{row.work_started_at ? `Инженер с ${calendarDate(row.work_started_at)}` : "Инженер"}</span>
                <span className="text-sm">Заказы: {row.order_count}</span>
                <span className="text-sm font-medium">{formatRubles(row.total_amount)}</span>
              </span>
            </summary>
            <div className="border-t px-3"><EngineerOrders orders={row.orders} /></div>
          </details>
        </li>
      ))}
    </ul>
  );
}

export function ReportSnapshot({ snapshot }: { snapshot: Snapshot }) {
  if (snapshot.revenue) return <RevenueTable revenue={snapshot.revenue} />;
  return (
    <>
      <p className="text-2xl font-semibold">Заказы: {snapshot.order_count}</p>
      {snapshot.engineers && <EngineerCards engineers={snapshot.engineers} />}
      {snapshot.orders && <CertificatesTable orders={snapshot.orders} />}
    </>
  );
}
