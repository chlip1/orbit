import { describe, expect, it } from "vitest";
import { PutWorkoutMapper } from "./putWorkoutMapper";

describe("storing a workout", () => {
  it("drops exercises that have no sets yet", () => {
    const session = PutWorkoutMapper.toEntity("2026-09-28", {
      plan: "upper-a",
      exercises: [
        { exerciseId: "chest-press-machine", sets: [{ kg: 40, reps: 10 }] },
        { exerciseId: "lat-pulldown", sets: [] },
      ],
    });

    expect(session.date).toBe("2026-09-28");
    expect(session.exercises.map(exercise => exercise.exerciseId)).toEqual(["chest-press-machine"]);
  });
});
