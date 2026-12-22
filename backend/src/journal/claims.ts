import { UnauthorizedError } from "@/journal/common";
import type { HttpApiEvent } from "@/journal/common/http/events";

function claimsOf(event: HttpApiEvent): Record<string, unknown> {
  return event.requestContext?.authorizer?.jwt?.claims ?? {};
}

export function callerId(event: HttpApiEvent): string {
  const sub = claimsOf(event).sub;
  if (typeof sub !== "string" || sub.length === 0) {
    throw new UnauthorizedError("Missing token subject.");
  }
  return sub;
}

export function callerGroups(event: HttpApiEvent): string[] {
  const groups = claimsOf(event)["cognito:groups"];
  const text = Array.isArray(groups) ? groups.join(" ") : typeof groups === "string" ? groups : "";
  return text
    .replace(/[[\]",]/g, " ")
    .split(/\s+/)
    .filter(group => group.length > 0);
}
