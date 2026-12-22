import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema, weekdaysSchema } from "@/journal/common";
import { cadenceSchema } from "@/journal/models";

export const createHabitRequestBodySchema = z.object({
  name: nonEmptyTextSchema,
  cadence: cadenceSchema,
  days: weekdaysSchema.optional(),
  from: isoDateSchema.optional(),
});

export type CreateHabitRequestBody = z.output<typeof createHabitRequestBodySchema>;
