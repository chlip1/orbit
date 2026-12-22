import { beforeEach, describe, expect, it, vi } from "vitest";

const reads = vi.hoisted(() => [] as string[]);

vi.mock("./store.js", () => ({
  Store: class {
    async get(kind: string, id: string) {
      reads.push(`${kind}#${id}`);
      return null;
    }
    async put() {}
    async memberIds() {
      return new Set<string>();
    }
  },
}));

const { handler } = await import("./handler.js");

const resubmit = (body: string | undefined) =>
  handler({
    rawPath: "/v1/payments/payment-123456/resubmit",
    body,
    requestContext: { http: { method: "POST" }, authorizer: { jwt: { claims: { sub: "member-wanda" } } } },
  } as never) as Promise<{ statusCode: number; body: string }>;

describe("POST /payments/:id/resubmit", () => {
  beforeEach(() => {
    reads.length = 0;
  });

  it.each([
    ["a number instead of a key", JSON.stringify({ proofKey: 5 })],
    ["an object", JSON.stringify({ proofKey: { $ne: null } })],
    ["a key outside receipts", JSON.stringify({ proofKey: "media/member-wanda/photo.jpg" })],
    ["a path traversal", JSON.stringify({ proofKey: "media/receipts/../secret.jpg" })],
  ])("rejects %s with 400 before reading the database", async (_case, body) => {
    const response = await resubmit(body);
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: "invalid_input" });
    expect(reads).toEqual([]);
  });

  it("answers broken JSON with 400, not 500", async () => {
    const response = await resubmit("{not json");
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body)).toEqual({ error: "invalid_json" });
  });

  it("accepts an empty body and a null key, then looks the payment up", async () => {
    expect((await resubmit(undefined)).statusCode).toBe(404);
    expect((await resubmit(JSON.stringify({ proofKey: null }))).statusCode).toBe(404);
    expect(reads).toEqual(["PAYMENT#payment-123456", "PAYMENT#payment-123456"]);
  });
});
