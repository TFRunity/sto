import type { components } from "../../../common/api/schema";

export type IntakeVehicle = components["schemas"]["IntakeVehicle"];
export type IntakeVehicleRequest = components["schemas"]["CreateIntakeVehicleRequest"];
export type IntakeClient = components["schemas"]["PersonSummary"];

export function prepareVehicle(ownerId: string, number: string, brand: string, vin: string): IntakeVehicleRequest {
  return { owner_id: ownerId, number: number.trim(), brand: brand.trim(), vin: vin.trim() };
}

export function intakeRequirements({ client, vehicle, missingVehicle, brand, vin }: {
  client?: IntakeClient;
  vehicle?: IntakeVehicle;
  missingVehicle: boolean;
  brand: string;
  vin: string;
}) {
  const ownerMismatch = Boolean(vehicle && client && vehicle.owner_id !== client.id);
  const messages: string[] = [];
  if (!client) messages.push("Выберите клиента.");
  if (ownerMismatch) messages.push("Выберите автомобиль этого клиента.");
  if (!vehicle) {
    if (!missingVehicle) messages.push("Найдите автомобиль по госномеру.");
    else if (!brand.trim() || !vin.trim()) messages.push("Укажите марку и VIN.");
  }
  return { ownerMismatch, message: messages.join(" "), canSubmit: messages.length === 0 };
}
