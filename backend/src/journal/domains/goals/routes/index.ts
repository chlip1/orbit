import type { Route } from "@/journal/common";
import { createGoalRoute } from "./createGoalRoute";
import { deleteGoalRoute } from "./deleteGoalRoute";
import { getGoalsRoute } from "./getGoalsRoute";
import { patchGoalRoute } from "./patchGoalRoute";

export const goalRoutes: Route[] = [getGoalsRoute, createGoalRoute, patchGoalRoute, deleteGoalRoute];
