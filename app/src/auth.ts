import { STORAGE } from "./brand";

const REGION = import.meta.env.VITE_COGNITO_REGION as string;
const CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID as string;
const STORE_KEY = STORAGE.session;
const SKEW_MS = 60_000;

export const PASSWORD_MIN_LENGTH = 12;

export type Session = { idToken: string; accessToken: string; refreshToken: string; expiresAt: number };

export type PasswordChallenge = { kind: "new-password"; login: string; challengeSession: string };

type Tokens = { IdToken?: string; AccessToken?: string; RefreshToken?: string; ExpiresIn?: number };

export class AuthError extends Error {}
export class NetworkError extends Error {}

function save(tokens: Tokens, fallbackRefresh?: string): Session {
  const refreshToken = tokens.RefreshToken ?? fallbackRefresh;
  if (!tokens.IdToken || !tokens.AccessToken || !refreshToken) throw new AuthError("Niepełna odpowiedź logowania.");
  const session: Session = {
    idToken: tokens.IdToken,
    accessToken: tokens.AccessToken,
    refreshToken,
    expiresAt: Date.now() + (tokens.ExpiresIn ?? 3600) * 1000,
  };
  localStorage.setItem(STORE_KEY, JSON.stringify(session));
  return session;
}

export function storedSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "null") as Session | null;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(STORE_KEY);
}

function message(type: string, fallback?: string): string {
  const detail = (fallback ?? "").toLowerCase();
  if (type.includes("NotAuthorized") && detail.includes("temporary password has expired"))
    return "Hasło startowe wygasło (jest ważne 7 dni). Poproś admina o nowe.";
  if (type.includes("NotAuthorized") && detail.includes("session is expired"))
    return "Minęło za dużo czasu. Zaloguj się hasłem startowym jeszcze raz.";
  if (type.includes("NotAuthorized")) return "Zły login albo hasło.";
  if (type.includes("UserNotFound")) return "Zły login albo hasło.";
  if (type.includes("TooManyRequests") || type.includes("LimitExceeded")) return "Za dużo prób. Odczekaj chwilę.";
  if (type.includes("InvalidPassword"))
    return `Hasło musi mieć co najmniej ${PASSWORD_MIN_LENGTH} znaków, w tym małą literę i cyfrę.`;
  return fallback ?? "Logowanie nie udało się.";
}

async function idp<T>(action: string, body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://cognito-idp.${REGION}.amazonaws.com/`, {
      method: "POST",
      headers: {
        "content-type": "application/x-amz-json-1.1",
        "x-amz-target": `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new NetworkError("Brak połączenia. Sprawdź internet.");
  }
  if (response.status >= 500) throw new NetworkError("Logowanie chwilowo nie działa.");
  const payload = (await response.json().catch(() => ({}))) as { __type?: string; message?: string };
  if (!response.ok) throw new AuthError(message(payload.__type ?? "", payload.message));
  return payload as T;
}

type AuthResponse = {
  AuthenticationResult?: Tokens;
  ChallengeName?: string;
  Session?: string;
  ChallengeParameters?: Record<string, string>;
};

export async function signIn(login: string, password: string): Promise<Session | PasswordChallenge> {
  const username = login.trim().toLowerCase();
  const result = await idp<AuthResponse>("InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    ClientId: CLIENT_ID,
    AuthParameters: { USERNAME: username, PASSWORD: password },
  });
  if (result.AuthenticationResult) return save(result.AuthenticationResult);
  if (result.ChallengeName === "NEW_PASSWORD_REQUIRED" && result.Session)
    return {
      kind: "new-password",
      login: result.ChallengeParameters?.USER_ID_FOR_SRP ?? username,
      challengeSession: result.Session,
    };
  throw new AuthError("To konto wymaga dodatkowego kroku logowania, którego apka nie obsługuje. Napisz do admina.");
}

export function isPasswordChallenge(result: Session | PasswordChallenge): result is PasswordChallenge {
  return "kind" in result && result.kind === "new-password";
}

export async function setFirstPassword(challenge: PasswordChallenge, next: string): Promise<Session> {
  const result = await idp<AuthResponse>("RespondToAuthChallenge", {
    ChallengeName: "NEW_PASSWORD_REQUIRED",
    ClientId: CLIENT_ID,
    Session: challenge.challengeSession,
    ChallengeResponses: { USERNAME: challenge.login, NEW_PASSWORD: next },
  });
  if (!result.AuthenticationResult) throw new AuthError("Nie udało się ustawić hasła. Zaloguj się jeszcze raz.");
  return save(result.AuthenticationResult);
}

let pending: Promise<Session> | null = null;

async function refresh(session: Session): Promise<Session> {
  if (!pending) {
    pending = idp<{ AuthenticationResult?: Tokens }>("InitiateAuth", {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: CLIENT_ID,
      AuthParameters: { REFRESH_TOKEN: session.refreshToken },
    })
      .then(result => {
        if (!result.AuthenticationResult) throw new AuthError("Sesja wygasła.");
        return save(result.AuthenticationResult, session.refreshToken);
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export async function validSession(force = false): Promise<Session | null> {
  const session = storedSession();
  if (!session) return null;
  if (!force && session.expiresAt - SKEW_MS > Date.now()) return session;
  try {
    return await refresh(session);
  } catch (cause) {
    if (cause instanceof NetworkError) return session;
    clearSession();
    return null;
  }
}

export async function changePassword(previous: string, next: string): Promise<void> {
  const session = await validSession();
  if (!session) throw new AuthError("Sesja wygasła. Zaloguj się ponownie.");
  await idp("ChangePassword", { AccessToken: session.accessToken, PreviousPassword: previous, ProposedPassword: next });
}

function claimsOf(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) return {};
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(part.length + ((4 - (part.length % 4)) % 4), "=");
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function accountLogin(session: Session | null): string | null {
  if (!session) return null;
  const login = claimsOf(session.idToken)["cognito:username"];
  return typeof login === "string" ? login : null;
}
