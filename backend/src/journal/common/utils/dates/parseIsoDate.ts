export function isoParts(date: string): [number, number, number] {
  return date.split("-").map(Number) as [number, number, number];
}

export function isoFormat(year: number, month: number, day: number): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}`;
}
