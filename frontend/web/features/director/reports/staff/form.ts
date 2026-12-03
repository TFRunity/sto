export function isReportMonth(value: string) {
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value) && value !== "9999-12";
}
