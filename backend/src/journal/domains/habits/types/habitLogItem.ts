import type { StoredItem } from "@/journal/common/dynamo";

export interface HabitLogItem extends StoredItem {
  date: string;
  habitIds: string[];
}
