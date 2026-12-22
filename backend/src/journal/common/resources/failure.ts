import { json, type ApiResponse } from "./apiResponse";

export function failure(statusCode: number, errorMessage: string): ApiResponse {
  return json(statusCode, { errorMessage });
}
