import { created, parse, route } from "@/journal/common";
import { NoteService } from "../services";
import { createNoteRequestBodySchema } from "../types";

export const createNoteRoute = route("POST", "/notes", async ({ userId, body }) =>
  created(await new NoteService(userId).create(parse(createNoteRequestBodySchema, body))),
);
