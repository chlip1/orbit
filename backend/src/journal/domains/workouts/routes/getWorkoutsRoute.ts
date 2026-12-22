import { ok, route } from "@/journal/common";
import { WorkoutService } from "../services";

export const getWorkoutsRoute = route(
  "GET",
  "/workouts",
  async ({ userId }) => ok(await new WorkoutService(userId).list()),
  { feature: "workouts" },
);
