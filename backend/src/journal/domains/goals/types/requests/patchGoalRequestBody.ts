import { z } from "zod";
import { nonEmptyTextSchema } from "@/journal/common";

export const patchGoalRequestBodySchema = z.object({
  text: nonEmptyTextSchema.optional(),
  done: z.boolean().optional(),
});

export type PatchGoalRequestBody = z.output<typeof patchGoalRequestBodySchema>;
