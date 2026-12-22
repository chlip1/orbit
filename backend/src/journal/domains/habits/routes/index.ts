import type { Route } from "@/journal/common";
import { createHabitRoute } from "./createHabitRoute";
import { deleteHabitRoute } from "./deleteHabitRoute";
import { getHabitLogRoute } from "./getHabitLogRoute";
import { getHabitsRoute } from "./getHabitsRoute";
import { patchHabitRoute } from "./patchHabitRoute";
import { putHabitLogDayRoute } from "./putHabitLogDayRoute";

export const habitRoutes: Route[] = [
  getHabitLogRoute,
  putHabitLogDayRoute,
  getHabitsRoute,
  createHabitRoute,
  patchHabitRoute,
  deleteHabitRoute,
];
