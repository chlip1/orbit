export interface ApiResponse {
  statusCode: number;
  headers: Record<string, string>;
  body?: string;
}

export const jsonHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(statusCode: number, body: unknown): ApiResponse {
  return { statusCode, headers: jsonHeaders, body: JSON.stringify(body) };
}
