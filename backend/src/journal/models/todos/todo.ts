import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, nonEmptyTextSchema } from "@/journal/common";
import { repeatSchema } from "./repeat";

export const todoSchema = z.object({
  id: z.guid(),
  text: nonEmptyTextSchema,
  done: z.boolean(),
  createdAt: isoDateTimeSchema,
  doneAt: isoDateTimeSchema.optional(),
  plannedFor: isoDateSchema.optional(),
  repeat: repeatSchema.optional(),
});

export type Todo = z.output<typeof todoSchema>;
