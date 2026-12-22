import { z } from "zod";
import { nonEmptyTextSchema } from "@/journal/common";

export const patchNoteRequestBodySchema = z.object({
  text: nonEmptyTextSchema,
});

export type PatchNoteRequestBody = z.output<typeof patchNoteRequestBodySchema>;
