import { noContent, route } from "@/journal/common";
import { GoalService } from "../services";
import type { GoalIdPathParams } from "../types";

export const deleteGoalRoute = route("DELETE", "/goals/:id", async ({ userId, params }) => {
  const { id } = params as unknown as GoalIdPathParams;
  await new GoalService(userId).remove(id);
  return noContent();
});
