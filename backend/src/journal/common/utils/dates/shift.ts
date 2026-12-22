import { daysInMonth } from "./daysInMonth";
import { isoFormat, isoParts } from "./parseIsoDate";

export function addDays(date: string, count: number): string {
  const [year, month, day] = isoParts(date);
  const shifted = new Date(Date.UTC(year, month - 1, day + count));
  return isoFormat(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

export function addMonths(date: string, count: number): string {
  const [year, month, day] = isoParts(date);
  const total = year * 12 + (month - 1) + count;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12) + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return isoFormat(targetYear, targetMonth, clampedDay);
}
