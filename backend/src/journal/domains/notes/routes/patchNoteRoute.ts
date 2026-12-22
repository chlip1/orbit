import { ok, parse, route } from "@/journal/common";
import { NoteService } from "../services";
import { patchNoteRequestBodySchema, type NoteIdPathParams } from "../types";

export const patchNoteRoute = route("PATCH", "/notes/:id", async ({ userId, params, body }) => {
  const { id } = params as unknown as NoteIdPathParams;
  return ok(await new NoteService(userId).patch(id, parse(patchNoteRequestBodySchema, body)));
});
