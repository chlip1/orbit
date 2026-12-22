import { created, parse, route } from "@/journal/common";
import { EventService } from "../services";
import { createEventRequestBodySchema } from "../types";

export const createEventRoute = route("POST", "/events", async ({ userId, body }) =>
  created(await new EventService(userId).create(parse(createEventRequestBodySchema, body))),
);
