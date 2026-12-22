import type { HabitLogItem } from "../types";

export class HabitLogMapper {
  static toLog(items: readonly HabitLogItem[]): Record<string, string[]> {
    const log: Record<string, string[]> = {};
    for (const item of items) {
      if (item.habitIds.length > 0) log[item.date] = item.habitIds;
    }
    return log;
  }
}
