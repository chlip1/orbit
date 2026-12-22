import { ok, parse, route } from "@/journal/common";
import { EventService } from "../services";
import { patchEventRequestBodySchema, type EventIdPathParams } from "../types";

export const patchEventRoute = route("PATCH", "/events/:id", async ({ userId, params, body }) => {
  const { id } = params as unknown as EventIdPathParams;
  return ok(await new EventService(userId).patch(id, parse(patchEventRequestBodySchema, body)));
});
