import { ok, parse, route } from "@/journal/common";
import { GoalService } from "../services";
import { patchGoalRequestBodySchema, type GoalIdPathParams } from "../types";

export const patchGoalRoute = route("PATCH", "/goals/:id", async ({ userId, params, body }) => {
  const { id } = params as unknown as GoalIdPathParams;
  return ok(await new GoalService(userId).patch(id, parse(patchGoalRequestBodySchema, body)));
});
