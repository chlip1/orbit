import type { StoredItem } from "@/journal/common/dynamo";
import type { WorkoutSession } from "@/journal/models";

export interface WorkoutSessionItem extends WorkoutSession, StoredItem {}
