import { ok, route } from "@/journal/common";
import { HabitService } from "../services";

export const getHabitsRoute = route("GET", "/habits", async ({ userId }) => ok(await new HabitService(userId).list()));
