import { addDays, addMonths } from "@/journal/common";
import type { Repeat } from "./repeat";

export function advancePlan(date: string, repeat: Repeat): string {
  if (repeat === "daily") return addDays(date, 1);
  if (repeat === "weekly") return addDays(date, 7);
  return addMonths(date, 1);
}
