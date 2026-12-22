import { noContent, route } from "@/journal/common";
import { NoteService } from "../services";
import type { NoteIdPathParams } from "../types";

export const deleteNoteRoute = route("DELETE", "/notes/:id", async ({ userId, params }) => {
  const { id } = params as unknown as NoteIdPathParams;
  await new NoteService(userId).remove(id);
  return noContent();
});
