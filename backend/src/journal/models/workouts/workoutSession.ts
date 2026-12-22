import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema } from "@/journal/common";
import { exerciseLogSchema } from "./exerciseLog";

export const workoutSessionSchema = z.object({
  date: isoDateSchema,
  plan: z.string().trim().min(1).max(64),
  exercises: z.array(exerciseLogSchema).max(40),
  updatedAt: isoDateTimeSchema,
});

export type WorkoutSession = z.output<typeof workoutSessionSchema>;
