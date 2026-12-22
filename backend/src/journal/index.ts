import {
  ApiError,
  BadRequestError,
  ForbiddenError,
  env,
  failure,
  featuresFor,
  logger,
  matchRoute,
  splitPath,
} from "@/journal/common";
import type { ApiResponse, HttpApiEvent, Route } from "@/journal/common";
import { callerGroups, callerId } from "./claims";
import { eventRoutes } from "./domains/events";
import { goalRoutes } from "./domains/goals";
import { habitRoutes } from "./domains/habits";
import { meRoutes } from "./domains/me";
import { noteRoutes } from "./domains/notes";
import { todoRoutes } from "./domains/todos";
import { workoutRoutes } from "./domains/workouts";

export const journalRoutes: readonly Route[] = [
  ...meRoutes,
  ...todoRoutes,
  ...habitRoutes,
  ...noteRoutes,
  ...goalRoutes,
  ...eventRoutes,
  ...workoutRoutes,
];

export const JOURNAL_COLLECTIONS: ReadonlySet<string> = new Set(journalRoutes.map(route => route.segments[0] ?? ""));

function relativeSegments(rawPath: string, basePath: string): string[] {
  const base = splitPath(basePath);
  const segments = splitPath(rawPath);
  const matchesBase = base.length > 0 && base.every((segment, index) => segments[index] === segment);
  return matchesBase ? segments.slice(base.length) : segments;
}

function pathOf(event: HttpApiEvent): string {
  return event.rawPath ?? event.requestContext?.http?.path ?? "/";
}

export function isJournalRequest(event: HttpApiEvent, basePath: string): boolean {
  const [collection] = relativeSegments(pathOf(event), basePath);
  return collection !== undefined && JOURNAL_COLLECTIONS.has(collection);
}

function queryOf(event: HttpApiEvent): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(event.queryStringParameters ?? {})) {
    if (value !== undefined) query[key] = value;
  }
  return query;
}

function bodyOf(event: HttpApiEvent): unknown {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  if (raw.trim().length === 0) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequestError("Invalid JSON body.");
  }
}

export async function journalHandler(event: HttpApiEvent): Promise<ApiResponse> {
  const method = event.requestContext?.http?.method ?? "GET";
  const rawPath = pathOf(event);

  try {
    const segments = relativeSegments(rawPath, env().basePath);
    const match = matchRoute(journalRoutes, method, segments);
    if (!match) return failure(404, `No route for ${method} /${segments.join("/")}`);

    const userId = callerId(event);
    const groups = callerGroups(event);
    if (match.route.feature && !featuresFor(groups).includes(match.route.feature)) {
      throw new ForbiddenError("This feature is not enabled for this account.");
    }

    return await match.route.handler({
      userId,
      groups,
      method,
      path: `/${segments.join("/")}`,
      params: match.params,
      query: queryOf(event),
      body: bodyOf(event),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.statusCode >= 500) logger.error("journal request failed", { method, rawPath, error: error.message });
      else
        logger.debug("journal request rejected", { method, rawPath, status: error.statusCode, error: error.message });
      return failure(error.statusCode, error.message);
    }
    logger.error("journal unhandled error", {
      method,
      rawPath,
      error: error instanceof Error ? error.message : String(error),
    });
    return failure(500, "Internal server error.");
  }
}
