import { ok, parse, route } from "@/journal/common";
import { GoalService } from "../services";
import { listGoalsQueryParamsSchema } from "../types";

export const getGoalsRoute = route("GET", "/goals", async ({ userId, query }) =>
  ok(await new GoalService(userId).list(parse(listGoalsQueryParamsSchema, query))),
);
