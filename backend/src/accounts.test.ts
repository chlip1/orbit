import { beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(() => [] as { command: string; input: Record<string, unknown> }[]);
const logged = vi.hoisted(() => [] as Record<string, unknown>[]);
const members = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock("@aws-sdk/client-cognito-identity-provider", () => {
  const command = (name: string) =>
    class {
      readonly name = name;
      constructor(readonly input: Record<string, unknown>) {}
    };
  return {
    AdminCreateUserCommand: command("AdminCreateUser"),
    AdminDeleteUserCommand: command("AdminDeleteUser"),
    AdminSetUserPasswordCommand: command("AdminSetUserPassword"),
    AdminUserGlobalSignOutCommand: command("AdminUserGlobalSignOut"),
    UsernameExistsException: class extends Error {},
    CognitoIdentityProviderClient: class {
      async send(request: { name: string; input: Record<string, unknown> }) {
        sent.push({ command: request.name, input: request.input });
        if (request.name === "AdminCreateUser") return { User: { Attributes: [{ Name: "sub", Value: "member-new" }] } };
        return {};
      }
    },
  };
});

vi.mock("./store.js", () => ({
  Store: class {
    async get(kind: string, id: string) {
      return kind === "MEMBER" ? (members.get(id) ?? null) : null;
    }
    async put(kind: string, item: Record<string, unknown>) {
      if (kind === "LOG") logged.push(item);
      if (kind === "MEMBER") members.set(item.id as string, item);
    }
    async memberIds() {
      return new Set(members.keys());
    }
  },
}));

const { handler } = await import("./handler.js");

const call = (method: string, path: string, sub: string, groups: string | null, body?: object) =>
  handler({
    rawPath: `/v1${path}`,
    ...(body && { body: JSON.stringify(body) }),
    requestContext: {
      http: { method },
      authorizer: { jwt: { claims: { sub, ...(groups !== null && { "cognito:groups": groups }) } } },
    },
  } as never) as Promise<{ statusCode: number; body: string }>;

describe("accounts made by an admin", () => {
  beforeEach(() => {
    sent.length = 0;
    logged.length = 0;
    members.clear();
    members.set("member-admin", { id: "member-admin", login: "admin", name: "Admin" });
    members.set("member-wanda", { id: "member-wanda", login: "wanda", name: "Wanda" });
  });

  it("creates a person with a strong temporary password that Cognito makes them change", async () => {
    const response = await call("POST", "/admin/users", "member-admin", "[admins]", { login: "nowy", name: "Nowy" });
    expect(response.statusCode).toBe(201);
    const { password } = JSON.parse(response.body) as { password: string };
    expect(password).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){4}$/);
    expect(sent).toEqual([
      {
        command: "AdminCreateUser",
        input: expect.objectContaining({ Username: "nowy", TemporaryPassword: password, MessageAction: "SUPPRESS" }),
      },
    ]);
    expect(sent.some(request => request.command === "AdminSetUserPassword")).toBe(false);
  });

  it("resets a password as temporary, signs the person out everywhere and leaves a trace for the crew", async () => {
    const response = await call("POST", "/admin/users/member-wanda/password", "member-admin", "[admins]");
    expect(response.statusCode).toBe(200);
    const { password } = JSON.parse(response.body) as { password: string };
    expect(sent).toEqual([
      {
        command: "AdminSetUserPassword",
        input: expect.objectContaining({ Username: "wanda", Password: password, Permanent: false }),
      },
      { command: "AdminUserGlobalSignOut", input: expect.objectContaining({ Username: "wanda" }) },
    ]);
    expect(logged).toEqual([
      expect.objectContaining({
        action: "member.password-reset",
        actorId: "member-admin",
        subjectId: "member-wanda",
        basketId: null,
        title: "Wanda",
      }),
    ]);
    expect(JSON.stringify(logged)).not.toContain(password);
  });

  it("refuses everyone outside the admins group, including look-alike group names", async () => {
    for (const groups of [null, "[members]", "[not-admins]", "[admins-old]"]) {
      const response = await call("POST", "/admin/users/member-wanda/password", "member-admin", groups);
      expect(response.statusCode).toBe(403);
    }
    expect(sent).toEqual([]);
    expect(logged).toEqual([]);
  });
});
