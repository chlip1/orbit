import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema } from "@/journal/common";

export const createNoteRequestBodySchema = z.object({
  text: nonEmptyTextSchema,
  day: isoDateSchema.optional(),
});

export type CreateNoteRequestBody = z.output<typeof createNoteRequestBodySchema>;
