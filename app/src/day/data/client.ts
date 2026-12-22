const BASE = import.meta.env.VITE_API_URL || "/v1";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const unauthorizedHandlers = new Set<() => void>();

export function onUnauthorized(handler: () => void) {
  unauthorizedHandlers.add(handler);
  return () => unauthorizedHandlers.delete(handler);
}

type TokenSource = () => string | null | Promise<string | null>;

let tokenSource: TokenSource = () => null;
let tokenRefresher: TokenSource | null = null;

export function setTokenSource(source: TokenSource) {
  tokenSource = source;
}

export function setTokenRefresher(refresher: TokenSource) {
  tokenRefresher = refresher;
}

const THROTTLED = new Set([429, 503]);
const RETRIES = 3;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let token = await tokenSource();
  const send = () =>
    fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "content-type": "application/json" }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  let response = await send();

  for (let attempt = 1; attempt <= RETRIES && THROTTLED.has(response.status); attempt++) {
    await wait(attempt * 300 + Math.random() * 200);
    response = await send();
  }

  if (response.status === 401 && tokenRefresher) {
    const fresh = await tokenRefresher();
    if (fresh && fresh !== token) {
      token = fresh;
      response = await send();
    }
  }

  if (response.status === 401) {
    for (const handler of unauthorizedHandlers) handler();
    throw new ApiError(401, "Sesja wygasła — zaloguj się ponownie");
  }

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { errorMessage?: string };
    throw new ApiError(response.status, payload.errorMessage ?? `Błąd ${response.status}`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, body),
  put: <T>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: (path: string) => request<void>("DELETE", path),
};
