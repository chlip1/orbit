import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, nonEmptyTextSchema } from "@/journal/common";
import { habitVersionSchema } from "./habitVersion";

export const habitSchema = z.object({
  id: z.guid(),
  name: nonEmptyTextSchema,
  versions: z.array(habitVersionSchema).min(1),
  createdAt: isoDateTimeSchema,
  archivedFrom: isoDateSchema.optional(),
});

export type Habit = z.output<typeof habitSchema>;
