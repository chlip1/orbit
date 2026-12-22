import { noContent, route } from "@/journal/common";
import { EventService } from "../services";
import type { EventIdPathParams } from "../types";

export const deleteEventRoute = route("DELETE", "/events/:id", async ({ userId, params }) => {
  const { id } = params as unknown as EventIdPathParams;
  await new EventService(userId).remove(id);
  return noContent();
});
