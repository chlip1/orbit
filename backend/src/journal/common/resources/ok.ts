import { json, type ApiResponse } from "./apiResponse";

export function ok(body: unknown): ApiResponse {
  return json(200, body);
}
