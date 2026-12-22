import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema } from "@/journal/common";
import { repeatSchema } from "@/journal/models";

export const patchTodoRequestBodySchema = z.object({
  text: nonEmptyTextSchema.optional(),
  done: z.boolean().optional(),
  plannedFor: isoDateSchema.nullish(),
  repeat: repeatSchema.nullish(),
});

export type PatchTodoRequestBody = z.output<typeof patchTodoRequestBodySchema>;
