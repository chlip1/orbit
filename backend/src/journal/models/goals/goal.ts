import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, nonEmptyTextSchema } from "@/journal/common";

export const goalSchema = z.object({
  id: z.guid(),
  week: isoDateSchema,
  text: nonEmptyTextSchema,
  done: z.boolean(),
  createdAt: isoDateTimeSchema,
  doneAt: isoDateTimeSchema.optional(),
});

export type Goal = z.output<typeof goalSchema>;
