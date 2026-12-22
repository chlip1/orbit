import { created, parse, route } from "@/journal/common";
import { GoalService } from "../services";
import { createGoalRequestBodySchema } from "../types";

export const createGoalRoute = route("POST", "/goals", async ({ userId, body }) =>
  created(await new GoalService(userId).create(parse(createGoalRequestBodySchema, body))),
);
