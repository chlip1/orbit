import { z } from "zod";

export const putHabitLogRequestBodySchema = z.object({
  habitIds: z.array(z.string().min(1)),
});

export type PutHabitLogRequestBody = z.output<typeof putHabitLogRequestBodySchema>;
