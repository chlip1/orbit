import type { StoredItem } from "@/journal/common/dynamo";
import type { Todo } from "@/journal/models";

export interface TodoItem extends Todo, StoredItem {}
