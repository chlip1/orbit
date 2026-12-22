import { ok, parse, route } from "@/journal/common";
import { HabitService } from "../services";
import { patchHabitRequestBodySchema, type HabitIdPathParams } from "../types";

export const patchHabitRoute = route("PATCH", "/habits/:id", async ({ userId, params, body }) => {
  const { id } = params as unknown as HabitIdPathParams;
  return ok(await new HabitService(userId).patch(id, parse(patchHabitRequestBodySchema, body)));
});
