import type { StoredItem } from "@/journal/common/dynamo";
import type { Goal } from "@/journal/models";

export interface GoalItem extends Goal, StoredItem {}
