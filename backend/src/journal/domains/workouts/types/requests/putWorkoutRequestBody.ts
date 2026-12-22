import { z } from "zod";
import { exerciseLogSchema } from "@/journal/models";

export const putWorkoutRequestBodySchema = z.object({
  plan: z.string().trim().min(1).max(64),
  exercises: z.array(exerciseLogSchema).max(40),
});

export type PutWorkoutRequestBody = z.output<typeof putWorkoutRequestBodySchema>;
