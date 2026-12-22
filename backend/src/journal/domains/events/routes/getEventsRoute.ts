import { ok, route } from "@/journal/common";
import { EventService } from "../services";

export const getEventsRoute = route("GET", "/events", async ({ userId }) => ok(await new EventService(userId).list()));
