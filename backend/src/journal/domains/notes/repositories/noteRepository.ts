import { ConflictError } from "@/journal/common";
import { DynamoRepository, type UpdateSpec } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, noteKey } from "@/journal/common/dynamo";
import type { NoteEntry } from "@/journal/models";
import type { NoteItem } from "../types";

export class NoteRepository extends DynamoRepository {
  async listItems(): Promise<NoteItem[]> {
    return this.queryPrefix<NoteItem>(SORT_KEY_PREFIX.note, { descending: true });
  }

  async list(): Promise<NoteEntry[]> {
    const items = await this.listItems();
    return items.map(item => this.strip<NoteEntry>(item));
  }

  async findById(id: string): Promise<{ note: NoteEntry; sortKey: string } | null> {
    const items = await this.listItems();
    const item = items.find(candidate => candidate.id === id);
    return item ? { note: this.strip<NoteEntry>(item), sortKey: item.SK } : null;
  }

  async create(note: NoteEntry): Promise<NoteEntry> {
    const stored = await this.putNew({ ...note, SK: noteKey(note.createdAt, note.id) });
    if (!stored) throw new ConflictError("Note already exists.");
    return note;
  }

  async update(sortKey: string, spec: UpdateSpec): Promise<NoteEntry | null> {
    const item = await this.updateItem<NoteItem>(sortKey, spec);
    return item ? this.strip<NoteEntry>(item) : null;
  }

  async remove(sortKey: string): Promise<boolean> {
    return this.deleteItem(sortKey);
  }
}
