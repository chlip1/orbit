const formatter = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const roundFormatter = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 });

export function formatMoney(cents: number): string {
  return `${formatter.format(Math.abs(cents) / 100)} zł`;
}

export function formatMoneyShort(cents: number): string {
  const value = Math.abs(cents) / 100;
  return Number.isInteger(value) || value >= 1000 ? `${roundFormatter.format(value)} zł` : formatMoney(cents);
}

export function parseMoney(input: string): number | null {
  const normalized = input.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isFinite(cents) ? cents : null;
}

export function centsToInput(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ",");
}

export function splitEqually(totalCents: number, memberIds: string[]): { memberId: string; amountCents: number }[] {
  if (memberIds.length === 0) return [];
  const base = Math.floor(totalCents / memberIds.length);
  const remainder = totalCents - base * memberIds.length;
  return memberIds.map((memberId, index) => ({ memberId, amountCents: base + (index < remainder ? 1 : 0) }));
}

/** Amount keypad: at most two decimals and seven digits before the comma. */
export function pressKey(current: string, key: string): string {
  if (key === "del") return current.slice(0, -1);
  if (key === ",") return current.includes(",") ? current : `${current || "0"},`;
  if (!/^\d$/.test(key)) return current;
  const [whole = "", fraction] = current.split(",");
  if (fraction !== undefined) return fraction.length >= 2 ? current : `${current}${key}`;
  if (whole === "0") return key;
  return whole.length >= 7 ? current : `${current}${key}`;
}
