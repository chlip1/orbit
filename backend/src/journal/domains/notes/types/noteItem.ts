import type { StoredItem } from "@/journal/common/dynamo";
import type { NoteEntry } from "@/journal/models";

export interface NoteItem extends NoteEntry, StoredItem {}
