import type { StoredItem } from "@/journal/common/dynamo";
import type { CalendarEvent } from "@/journal/models";

export interface CalendarEventItem extends Omit<CalendarEvent, "skip">, StoredItem {
  skip?: Set<string> | string[];
}
