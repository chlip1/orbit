import { randomUUID } from "node:crypto";
import { nowIso, today } from "@/journal/common";
import { noteEntrySchema, type NoteEntry } from "@/journal/models";
import type { CreateNoteRequestBody } from "../types";

export class CreateNoteMapper {
  static toEntity(body: CreateNoteRequestBody): NoteEntry {
    return noteEntrySchema.parse({
      id: randomUUID(),
      day: body.day ?? today(),
      createdAt: nowIso(),
      text: body.text,
    });
  }
}
