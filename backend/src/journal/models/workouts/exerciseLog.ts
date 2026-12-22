import { z } from "zod";
import { workoutSetSchema } from "./workoutSet";

export const exerciseLogSchema = z.object({
  exerciseId: z.string().trim().min(1).max(64),
  sets: z.array(workoutSetSchema).max(20),
});

export type ExerciseLog = z.output<typeof exerciseLogSchema>;
