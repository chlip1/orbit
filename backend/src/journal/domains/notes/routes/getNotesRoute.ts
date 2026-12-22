import { ok, parse, route } from "@/journal/common";
import { NoteService } from "../services";
import { listNotesQueryParamsSchema } from "../types";

export const getNotesRoute = route("GET", "/notes", async ({ userId, query }) =>
  ok(await new NoteService(userId).list(parse(listNotesQueryParamsSchema, query))),
);
