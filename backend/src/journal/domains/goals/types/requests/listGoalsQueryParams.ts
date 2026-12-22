import { z } from "zod";
import { isoDateSchema } from "@/journal/common";

export const listGoalsQueryParamsSchema = z.object({
  week: isoDateSchema.optional(),
});

export type ListGoalsQueryParams = z.output<typeof listGoalsQueryParamsSchema>;
