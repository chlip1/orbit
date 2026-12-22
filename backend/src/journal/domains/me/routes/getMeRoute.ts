import { featuresFor, ok, route } from "@/journal/common";

export const getMeRoute = route("GET", "/me", async ({ groups }) => ok({ features: featuresFor(groups) }));
