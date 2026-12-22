import { json, type ApiResponse } from "./apiResponse";

export function created(body: unknown): ApiResponse {
  return json(201, body);
}
