import { BadRequestError, isIsoDate, ok, parse, route } from "@/journal/common";
import { HabitService } from "../services";
import { putHabitLogRequestBodySchema, type HabitLogDatePathParams } from "../types";

export const putHabitLogDayRoute = route("PUT", "/habits/log/:date", async ({ userId, params, body }) => {
  const { date } = params as unknown as HabitLogDatePathParams;
  if (!isIsoDate(date)) throw new BadRequestError("date must be an ISO date (YYYY-MM-DD)");
  const payload = parse(putHabitLogRequestBodySchema, body);
  return ok(await new HabitService(userId).putLog(date, payload.habitIds));
});
