import { ok, route } from "@/journal/common";
import { HabitService } from "../services";

export const getHabitLogRoute = route("GET", "/habits/log", async ({ userId }) =>
  ok(await new HabitService(userId).log()),
);
