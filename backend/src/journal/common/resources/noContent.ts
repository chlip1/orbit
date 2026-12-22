import type { ApiResponse } from "./apiResponse";

export function noContent(): ApiResponse {
  return { statusCode: 204, headers: { "cache-control": "no-store" } };
}
