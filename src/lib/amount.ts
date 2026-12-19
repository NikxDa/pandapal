export function parseAmountInCents(value: string) {
  const match = /^(\d{1,9})(?:[,.](\d{1,2}))?$/.exec(value);
  if (!match) return 0;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
export const formatDecimal = (amountInCents: number, separator: "," | "." = ",") =>
  (amountInCents / 100).toFixed(2).replace(".", separator);
