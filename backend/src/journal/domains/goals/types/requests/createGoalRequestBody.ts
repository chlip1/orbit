import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema } from "@/journal/common";

export const createGoalRequestBodySchema = z.object({
  week: isoDateSchema,
  text: nonEmptyTextSchema,
});

export type CreateGoalRequestBody = z.output<typeof createGoalRequestBodySchema>;
