import { nowIso } from "@/journal/common";
import { workoutSessionSchema, type WorkoutSession } from "@/journal/models";
import type { PutWorkoutRequestBody } from "../types";

export class PutWorkoutMapper {
  static toEntity(date: string, body: PutWorkoutRequestBody): WorkoutSession {
    return workoutSessionSchema.parse({
      date,
      plan: body.plan,
      exercises: body.exercises.filter(exercise => exercise.sets.length > 0),
      updatedAt: nowIso(),
    });
  }
}
