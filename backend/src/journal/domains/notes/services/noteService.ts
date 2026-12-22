import { NotFoundError } from "@/journal/common";
import type { NoteEntry } from "@/journal/models";
import { CreateNoteMapper, PatchNoteMapper } from "../mappers";
import { NoteRepository } from "../repositories";
import type { CreateNoteRequestBody, ListNotesQueryParams, PatchNoteRequestBody } from "../types";

export class NoteService {
  private readonly repository: NoteRepository;

  constructor(userId: string, repository?: NoteRepository) {
    this.repository = repository ?? new NoteRepository(userId);
  }

  async list(query: ListNotesQueryParams): Promise<{ notes: NoteEntry[] }> {
    const needle = query.q?.trim().toLowerCase();
    const notes = (await this.repository.list())
      .filter(note => (query.day ? note.day === query.day : true))
      .filter(note => (needle ? note.text.toLowerCase().includes(needle) : true));
    return { notes };
  }

  async create(body: CreateNoteRequestBody): Promise<NoteEntry> {
    return this.repository.create(CreateNoteMapper.toEntity(body));
  }

  async patch(id: string, body: PatchNoteRequestBody): Promise<NoteEntry> {
    const found = await this.locate(id);
    const updated = await this.repository.update(found.sortKey, PatchNoteMapper.toUpdateSpec(body));
    if (!updated) throw new NotFoundError("Note not found.");
    return updated;
  }

  async remove(id: string): Promise<void> {
    const found = await this.locate(id);
    const removed = await this.repository.remove(found.sortKey);
    if (!removed) throw new NotFoundError("Note not found.");
  }

  private async locate(id: string) {
    const found = await this.repository.findById(id);
    if (!found) throw new NotFoundError("Note not found.");
    return found;
  }
}
