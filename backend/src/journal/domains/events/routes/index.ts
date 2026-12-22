import type { Route } from "@/journal/common";
import { createEventRoute } from "./createEventRoute";
import { deleteEventRoute } from "./deleteEventRoute";
import { getEventsRoute } from "./getEventsRoute";
import { patchEventRoute } from "./patchEventRoute";

export const eventRoutes: Route[] = [getEventsRoute, createEventRoute, patchEventRoute, deleteEventRoute];
