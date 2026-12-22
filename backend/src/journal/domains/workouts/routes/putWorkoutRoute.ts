import { BadRequestError, isIsoDate, ok, parse, route } from "@/journal/common";
import { WorkoutService } from "../services";
import { putWorkoutRequestBodySchema, type WorkoutDatePathParams } from "../types";

export const putWorkoutRoute = route(
  "PUT",
  "/workouts/:date",
  async ({ userId, params, body }) => {
    const { date } = params as unknown as WorkoutDatePathParams;
    if (!isIsoDate(date)) throw new BadRequestError("date must be an ISO date (YYYY-MM-DD)");
    return ok(await new WorkoutService(userId).put(date, parse(putWorkoutRequestBodySchema, body)));
  },
  { feature: "workouts" },
);
