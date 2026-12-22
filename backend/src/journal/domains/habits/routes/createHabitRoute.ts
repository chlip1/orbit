import { created, parse, route } from "@/journal/common";
import { HabitService } from "../services";
import { createHabitRequestBodySchema } from "../types";

export const createHabitRoute = route("POST", "/habits", async ({ userId, body }) =>
  created(await new HabitService(userId).create(parse(createHabitRequestBodySchema, body))),
);
