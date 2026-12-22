import type { StoredItem } from "@/journal/common/dynamo";
import type { Habit } from "@/journal/models";

export interface HabitItem extends Habit, StoredItem {}
