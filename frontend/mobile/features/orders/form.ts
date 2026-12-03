import { isPaidAndStockDeducted } from "../../../common/orders/payment";
import type { Order, OrderWrite } from "./controller";
import type { PositionKind } from "./search/form";

export function availableStages(order: Order): Order["stage"][] {
  if (order.status !== "active" && order.status !== "paid") return [];
  const workStages: Order["stage"][] = ["принят", "в_работе", "готов"];
  return isPaidAndStockDeducted(order) ? [...workStages, "выдан"] : workStages;
}

export function canCancelOrder(order: Order) {
  return order.status === "requested" || order.status === "active";
}

function readPositionQuantity(input: string) {
  const text = input.trim();
  if (!/^\d+$/.test(text)) return undefined;
  const quantity = Number(text);
  return quantity >= 1 && quantity <= 2147483647 ? quantity : undefined;
}

export function readPositionForm(kind: PositionKind, id: string, input: string): OrderWrite | undefined {
  const quantity = readPositionQuantity(input);
  if (quantity === undefined) return undefined;

  return kind === "item"
    ? { action: "items", body: { item_id: id, quantity } }
    : { action: "services", body: { service_id: id, quantity } };
}

const nextWorkStage: Partial<Record<Order["stage"], Order["stage"]>> = {
  принят: "в_работе",
  в_работе: "готов",
  готов: "выдан",
};

export const stageActions: Record<Order["stage"], string> = {
  принят: "Вернуть на этап приёма",
  в_работе: "Начать работу",
  готов: "Отметить готовым",
  выдан: "Выдать автомобиль",
};

export function orderStageActions(order: Order) {
  const allowed = availableStages(order).filter((stage) => stage !== order.stage);
  const next = nextWorkStage[order.stage];
  const primary = next && allowed.includes(next) ? next : undefined;
  return { primary, others: allowed.filter((stage) => stage !== primary) };
}
