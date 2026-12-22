import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema } from "@/journal/common";
import { repeatSchema } from "@/journal/models";

export const createTodoRequestBodySchema = z.object({
  text: nonEmptyTextSchema,
  plannedFor: isoDateSchema.nullish(),
  repeat: repeatSchema.nullish(),
});

export type CreateTodoRequestBody = z.output<typeof createTodoRequestBodySchema>;
