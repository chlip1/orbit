import { isTrue, noContent, route } from "@/journal/common";
import { HabitService } from "../services";
import type { DeleteHabitQueryParams, HabitIdPathParams } from "../types";

export const deleteHabitRoute = route("DELETE", "/habits/:id", async ({ userId, params, query }) => {
  const { id } = params as unknown as HabitIdPathParams;
  const { force } = query as DeleteHabitQueryParams;
  await new HabitService(userId).remove(id, isTrue(force));
  return noContent();
});
