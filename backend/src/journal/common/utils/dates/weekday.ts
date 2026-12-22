import { isoParts } from "./parseIsoDate";
import { addDays } from "./shift";

export function weekdayIndex(date: string): number {
  const [year, month, day] = isoParts(date);
  return (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
}

export function mondayOf(date: string): string {
  return addDays(date, -weekdayIndex(date));
}
