import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as CasinoModule from "./casino.js";
import type * as PresenceModule from "./presence.js";

const granted = vi.hoisted(() => [] as { scope: string; memberId: string; amount: number }[]);
const logged = vi.hoisted(() => [] as unknown[]);

vi.mock("./store.js", () => ({
  Store: class {
    async get(kind: string, id: string) {
      return kind === "BASKET" && id === "b-narty" ? { id, memberIds: ["member-admin", "member-ela"] } : null;
    }
    async put(kind: string, item: unknown) {
      if (kind === "LOG") logged.push(item);
    }
    async memberIds() {
      return new Set(["member-admin", "member-ela", "member-jarema"]);
    }
  },
}));

vi.mock("./presence.js", async importOriginal => ({
  ...(await importOriginal<typeof PresenceModule>()),
  Presence: class {
    async list() {
      return [];
    }
    async touch() {}
    async leave() {}
  },
}));

vi.mock("./realtime.js", () => ({
  Realtime: class {
    async present() {
      return [];
    }
    async broadcast() {}
    async schedule() {}
  },
}));

vi.mock("./casino.js", async importOriginal => {
  const original = await importOriginal<typeof CasinoModule>();
  return {
    ...original,
    Casino: class {
      async grant(scope: string, memberId: string, amount: number) {
        granted.push({ scope, memberId, amount });
      }
      async lobby() {
        return { changed: false, wakeAt: null };
      }
      async table_() {
        return { roundId: "none", players: [], bets: [], spins: [] };
      }
    },
  };
});

const { handler } = await import("./handler.js");

const grant = (sub: string, body: object, admin = false, scope = "b-narty") =>
  handler({
    rawPath: `/v1/casino/${scope}/grant`,
    body: JSON.stringify(body),
    requestContext: {
      http: { method: "POST" },
      authorizer: { jwt: { claims: { sub, ...(admin && { "cognito:groups": "[admins]" }) } } },
    },
  } as never) as Promise<{ statusCode: number; body: string }>;

describe("POST /casino/:scope/grant", () => {
  beforeEach(() => {
    granted.length = 0;
    logged.length = 0;
  });

  it("refuses a member who is not an admin", async () => {
    const response = await grant("member-ela", { memberId: "member-ela", amount: 500 });
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body)).toEqual({ error: "admin_only" });
    expect(granted).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("lets an admin of the group give and take, and logs both", async () => {
    expect((await grant("member-admin", { memberId: "member-ela", amount: 500 }, true)).statusCode).toBe(200);
    expect((await grant("member-admin", { memberId: "member-ela", amount: -500 }, true)).statusCode).toBe(200);
    expect(granted).toEqual([
      { scope: "b-narty", memberId: "member-ela", amount: 500 },
      { scope: "b-narty", memberId: "member-ela", amount: -500 },
    ]);
    expect(logged).toMatchObject([
      { action: "chips.grant", toId: "member-ela", amountCents: 500, basketId: "b-narty", actorId: "member-admin" },
      { action: "chips.grant", toId: "member-ela", amountCents: -500, basketId: "b-narty", actorId: "member-admin" },
    ]);
  });

  it("keeps an admin outside the group away from its chips", async () => {
    const response = await grant("member-jarema", { memberId: "member-ela", amount: 500 }, true);
    expect(response.statusCode).toBe(404);
    expect(granted).toEqual([]);
  });

  it("grants only to members of the group, and never zero or more than a million", async () => {
    expect((await grant("member-admin", { memberId: "member-jarema", amount: 500 }, true)).statusCode).toBe(400);
    expect((await grant("member-admin", { memberId: "member-ela", amount: 0 }, true)).statusCode).toBe(400);
    expect((await grant("member-admin", { memberId: "member-ela", amount: 1_000_001 }, true)).statusCode).toBe(400);
    expect(granted).toEqual([]);
  });
});
