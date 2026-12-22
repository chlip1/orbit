import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AuthError, isPasswordChallenge, PASSWORD_MIN_LENGTH, setFirstPassword, signIn, storedSession } from "./auth";
import { SignIn } from "./screens/SignIn";

const tokens = { IdToken: "id", AccessToken: "access", RefreshToken: "refresh", ExpiresIn: 3600 };

type Call = { target: string; body: Record<string, unknown> };

function cognito(replies: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const call = {
      target: String((init.headers as Record<string, string>)["x-amz-target"]).split(".")[1] ?? "",
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
    };
    calls.push(call);
    const reply = replies(call);
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  });
  return calls;
}

beforeEach(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("signing in with a temporary password", () => {
  it("returns the new-password challenge instead of a session", async () => {
    const calls = cognito(() => ({
      body: { ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "challenge-1", ChallengeParameters: { USER_ID_FOR_SRP: "wanda" } },
    }));
    const result = await signIn(" Wanda ", "abcd-efgh-jkmn-pqrs-tuv2");
    expect(isPasswordChallenge(result)).toBe(true);
    expect(result).toEqual({ kind: "new-password", login: "wanda", challengeSession: "challenge-1" });
    expect(calls[0]?.body).toMatchObject({ AuthFlow: "USER_PASSWORD_AUTH", AuthParameters: { USERNAME: "wanda" } });
    expect(storedSession()).toBeNull();
  });

  it("answers the challenge with the new password and keeps the session", async () => {
    const calls = cognito(() => ({ body: { AuthenticationResult: tokens } }));
    const session = await setFirstPassword({ kind: "new-password", login: "wanda", challengeSession: "challenge-1" }, "moje-wlasne-haslo-7");
    expect(calls[0]).toEqual({
      target: "RespondToAuthChallenge",
      body: {
        ChallengeName: "NEW_PASSWORD_REQUIRED",
        ClientId: undefined,
        Session: "challenge-1",
        ChallengeResponses: { USERNAME: "wanda", NEW_PASSWORD: "moje-wlasne-haslo-7" },
      },
    });
    expect(session.refreshToken).toBe("refresh");
    expect(storedSession()?.idToken).toBe("id");
  });

  it("signs in straight away once the password is permanent", async () => {
    cognito(() => ({ body: { AuthenticationResult: tokens } }));
    const result = await signIn("wanda", "moje-wlasne-haslo-7");
    expect(isPasswordChallenge(result)).toBe(false);
  });

  it("explains an expired temporary password and an expired challenge", async () => {
    cognito(() => ({
      status: 400,
      body: { __type: "NotAuthorizedException", message: "Temporary password has expired and must be reset by an administrator." },
    }));
    await expect(signIn("wanda", "x")).rejects.toThrow(/wygasło/);
    cognito(() => ({ status: 400, body: { __type: "NotAuthorizedException", message: "Invalid session for the user, session is expired." } }));
    await expect(setFirstPassword({ kind: "new-password", login: "wanda", challengeSession: "old" }, "moje-wlasne-haslo-7")).rejects.toThrow(
      /Minęło za dużo czasu/,
    );
  });

  it("refuses challenges the app does not handle", async () => {
    cognito(() => ({ body: { ChallengeName: "SMS_MFA", Session: "s" } }));
    await expect(signIn("wanda", "x")).rejects.toBeInstanceOf(AuthError);
  });

  it("shows the set-your-own-password form for a pending challenge", () => {
    const html = renderToStaticMarkup(
      <SignIn onSignedIn={() => undefined} initialChallenge={{ kind: "new-password", login: "wanda", challengeSession: "s" }} />,
    );
    expect(html).toContain("Ustaw własne");
    expect(html).toContain(`minLength="${PASSWORD_MIN_LENGTH}"`);
    expect(html).toContain('autoComplete="new-password"');
  });
});
