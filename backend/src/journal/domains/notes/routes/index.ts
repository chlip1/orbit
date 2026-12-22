import type { Route } from "@/journal/common";
import { createNoteRoute } from "./createNoteRoute";
import { deleteNoteRoute } from "./deleteNoteRoute";
import { getNotesRoute } from "./getNotesRoute";
import { patchNoteRoute } from "./patchNoteRoute";

export const noteRoutes: Route[] = [getNotesRoute, createNoteRoute, patchNoteRoute, deleteNoteRoute];
