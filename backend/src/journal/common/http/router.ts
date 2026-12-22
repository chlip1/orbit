import type { Feature } from "../features/feature";
import type { ApiResponse } from "../resources";

export interface RequestContext {
  userId: string;
  groups: readonly string[];
  method: string;
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
}

export type RouteHandler = (context: RequestContext) => Promise<ApiResponse>;

export interface Route {
  method: string;
  segments: string[];
  handler: RouteHandler;
  feature?: Feature;
}

export interface RouteOptions {
  feature?: Feature;
}

export function route(method: string, path: string, handler: RouteHandler, options: RouteOptions = {}): Route {
  return {
    method: method.toUpperCase(),
    segments: splitPath(path),
    handler,
    ...(options.feature ? { feature: options.feature } : {}),
  };
}

export function splitPath(path: string): string[] {
  return path.split("/").filter(segment => segment.length > 0);
}

export interface RouteMatch {
  route: Route;
  params: Record<string, string>;
}

export function matchRoute(routes: readonly Route[], method: string, segments: readonly string[]): RouteMatch | null {
  const wanted = method.toUpperCase();
  for (const candidate of routes) {
    if (candidate.method !== wanted) continue;
    if (candidate.segments.length !== segments.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let index = 0; index < candidate.segments.length; index += 1) {
      const pattern = candidate.segments[index] as string;
      const actual = segments[index] as string;
      if (pattern.startsWith(":")) {
        params[pattern.slice(1)] = decodeURIComponent(actual);
        continue;
      }
      if (pattern !== actual) {
        matched = false;
        break;
      }
    }
    if (matched) return { route: candidate, params };
  }
  return null;
}
