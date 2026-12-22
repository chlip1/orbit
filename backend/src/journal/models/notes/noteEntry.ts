import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, nonEmptyTextSchema } from "@/journal/common";

export const noteEntrySchema = z.object({
  id: z.guid(),
  day: isoDateSchema,
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema.optional(),
  text: nonEmptyTextSchema,
});

export type NoteEntry = z.output<typeof noteEntrySchema>;
