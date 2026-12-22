import { BadRequestError, isIsoDate, noContent, route } from "@/journal/common";
import { WorkoutService } from "../services";
import type { WorkoutDatePathParams } from "../types";

export const deleteWorkoutRoute = route(
  "DELETE",
  "/workouts/:date",
  async ({ userId, params }) => {
    const { date } = params as unknown as WorkoutDatePathParams;
    if (!isIsoDate(date)) throw new BadRequestError("date must be an ISO date (YYYY-MM-DD)");
    await new WorkoutService(userId).remove(date);
    return noContent();
  },
  { feature: "workouts" },
);
