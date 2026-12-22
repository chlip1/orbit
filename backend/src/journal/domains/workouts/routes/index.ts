import type { Route } from "@/journal/common";
import { deleteWorkoutRoute } from "./deleteWorkoutRoute";
import { getWorkoutsRoute } from "./getWorkoutsRoute";
import { putWorkoutRoute } from "./putWorkoutRoute";

export const workoutRoutes: Route[] = [getWorkoutsRoute, putWorkoutRoute, deleteWorkoutRoute];
