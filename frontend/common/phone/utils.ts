export function normalizeRussianPhone(value: string) {
  if (!/^[+\d()\s-]+$/.test(value)) return undefined;

  const digits = value.replace(/\D/g, "");
  return /^[78]\d{10}$/.test(digits) ? `+7${digits.slice(1)}` : undefined;
}
export const russianPhonePlaceholder = "+7 (___) ___-__-__";

export function formatRussianPhoneInput(value: string) {
  const digits = value.replace(/\D/g, "");
  const hasPrefix = /^\s*\+7/.test(value) || /^[78](?:\d{10})?$/.test(digits);
  const number = (hasPrefix ? digits.slice(1) : digits).slice(0, 10);
  if (!number) return hasPrefix ? "+7" : "";

  const area = number.slice(0, 3);
  const exchange = number.slice(3, 6);
  const firstPair = number.slice(6, 8);
  const lastPair = number.slice(8);
  return `+7 (${area}${exchange ? `) ${exchange}` : ""}${firstPair ? `-${firstPair}` : ""}${lastPair ? `-${lastPair}` : ""}`;
}
