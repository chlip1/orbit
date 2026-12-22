import { z } from "zod";

export const workoutSetSchema = z.object({
  kg: z.number().min(0).max(1000),
  reps: z.number().int().min(0).max(1000),
});

export type WorkoutSet = z.output<typeof workoutSetSchema>;
