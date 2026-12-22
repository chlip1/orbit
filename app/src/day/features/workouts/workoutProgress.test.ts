import { describe, expect, it } from "vitest";
import type { WorkoutSession } from "@/day/data/types";
import { exerciseById } from "./workoutPlan";
import {
  isTrainingDay,
  lastPerformance,
  nextTarget,
  parseKg,
  parseReps,
  progressSeries,
  sessionSummary,
  suggestedPlan,
} from "./workoutProgress";

const session = (date: string, plan: string, sets: { kg: number; reps: number }[] = []): WorkoutSession => ({
  date,
  plan,
  exercises: sets.length > 0 ? [{ exerciseId: "chest-press-machine", sets }] : [],
  updatedAt: `${date}T18:00:00.000Z`,
});

const chestPress = exerciseById("chest-press-machine")!;

describe("which workout comes next", () => {
  it("starts with A", () => {
    expect(suggestedPlan([], "2026-09-28")).toBe("upper-a");
  });

  it("alternates from the last session, not from the calendar", () => {
    expect(suggestedPlan([session("2026-09-28", "upper-a")], "2026-09-30")).toBe("upper-b");
    expect(suggestedPlan([session("2026-09-28", "upper-a"), session("2026-09-30", "upper-b")], "2026-10-05")).toBe(
      "upper-a"
    );
  });

  it("keeps the plan of a day that already has a session", () => {
    expect(suggestedPlan([session("2026-09-28", "upper-a"), session("2026-09-30", "upper-a")], "2026-09-30")).toBe(
      "upper-a"
    );
  });
});

describe("training days", () => {
  it("are Monday, Wednesday and Friday", () => {
    expect(["2026-09-28", "2026-09-29", "2026-09-30", "2026-10-02", "2026-10-04"].map(isTrainingDay)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
  });
});

describe("the last performance", () => {
  it("is the latest earlier session with that exercise", () => {
    const sessions = [
      session("2026-09-21", "upper-a", [{ kg: 35, reps: 12 }]),
      session("2026-09-23", "upper-b"),
      session("2026-09-28", "upper-a", [{ kg: 40, reps: 10 }]),
    ];
    expect(lastPerformance(sessions, "chest-press-machine", "2026-09-28")?.date).toBe("2026-09-21");
    expect(lastPerformance(sessions, "chest-press-machine", "2026-09-29")?.date).toBe("2026-09-28");
    expect(lastPerformance(sessions, "chest-press-machine", "2026-09-21")).toBeNull();
  });
});

describe("double progression", () => {
  it("adds weight once every working set reaches the top of the range", () => {
    const last = { date: "2026-09-28", sets: [12, 12, 12].map(reps => ({ kg: 40, reps })) };
    expect(nextTarget(chestPress, last)).toEqual({ kg: 45, increase: true });
  });

  it("holds the weight while any set falls short", () => {
    const last = { date: "2026-09-28", sets: [12, 12, 10].map(reps => ({ kg: 40, reps })) };
    expect(nextTarget(chestPress, last)).toEqual({ kg: 40, increase: false });
  });

  it("holds the weight when fewer sets than planned were done", () => {
    const last = { date: "2026-09-28", sets: [12, 12].map(reps => ({ kg: 40, reps })) };
    expect(nextTarget(chestPress, last)?.increase).toBe(false);
  });

  it("judges only the sets at the top weight", () => {
    const last = {
      date: "2026-09-28",
      sets: [
        { kg: 45, reps: 8 },
        { kg: 40, reps: 12 },
        { kg: 40, reps: 12 },
      ],
    };
    expect(nextTarget(chestPress, last)).toEqual({ kg: 45, increase: false });
  });
});

describe("progress over time", () => {
  it("takes the heaviest set of each session and its best reps", () => {
    const points = progressSeries(
      [
        session("2026-09-21", "upper-a", [
          { kg: 35, reps: 12 },
          { kg: 37.5, reps: 8 },
          { kg: 37.5, reps: 9 },
        ]),
        session("2026-09-23", "upper-b"),
      ],
      "chest-press-machine"
    );
    expect(points).toEqual([{ date: "2026-09-21", kg: 37.5, reps: 9 }]);
  });

  it("sums volume as weight times reps", () => {
    expect(sessionSummary(session("2026-09-21", "upper-a", [{ kg: 40, reps: 10 }, { kg: 40, reps: 8 }]))).toEqual({
      sets: 2,
      volume: 720,
    });
  });
});

describe("reading what was typed", () => {
  it("accepts a Polish decimal comma", () => {
    expect(parseKg("42,5")).toBe(42.5);
    expect(parseKg("")).toBeNull();
    expect(parseKg("-3")).toBeNull();
  });

  it("accepts whole repetitions only", () => {
    expect(parseReps("12")).toBe(12);
    expect(parseReps("1.5")).toBeNull();
  });
});
