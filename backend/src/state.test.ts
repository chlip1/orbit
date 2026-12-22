import { describe, expect, it, vi } from "vitest";

vi.mock("./store.js", () => ({
  Store: class {
    constructor(readonly table: string) {}
    async snapshot() {
      return {
        members: [{ id: "member-1", login: "ela", name: "Ela", photoKey: null, createdAt: "2026-01-01T00:00:00.000Z" }],
        expenses: [
          {
            id: "x1",
            title: "Pizza",
            amountCents: 1000,
            payerId: "member-1",
            date: "2026-12-20",
            category: "food",
            splitMode: "equal",
            shares: [{ memberId: "member-1", amountCents: 1000 }],
            receiptKey: "media/receipts/member-1/a.jpg",
            basketId: null,
            disputes: [],
            createdBy: "member-1",
            createdAt: "2026-12-20T10:00:00.000Z",
            updatedAt: null,
            updatedBy: null,
          },
        ],
        payments: [],
        log: [],
        baskets: [],
        comments: [],
      };
    }
    async memberIds() {
      return new Set(["member-1"]);
    }
  },
}));

const { handler } = await import("./handler.js");

const state = (sub: string) =>
  handler({
    rawPath: "/v1/state",
    requestContext: { http: { method: "GET" }, authorizer: { jwt: { claims: { sub } } } },
  } as never) as Promise<{ statusCode: number; body: string }>;

describe("GET /state", () => {
  it("serves the group to its members", async () => {
    const response = await state("member-1");
    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).expenses).toHaveLength(1);
  });

  it("shows nothing of the group to a journal-only account", async () => {
    const response = await state("journal-only");
    expect(response.statusCode).toBe(403);
    expect(JSON.parse(response.body)).toEqual({ error: "no_profile" });
  });
});
