import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as PresenceModule from "./presence.js";
import { fakeTable } from "./testing/fakeDynamo.js";

vi.mock("@aws-sdk/client-dynamodb", () => ({ DynamoDBClient: class {} }));
vi.mock("@aws-sdk/lib-dynamodb", async () => (await import("./testing/fakeDynamo.js")).fakeDocumentModule());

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

const { handler } = await import("./handler.js");
const { Casino } = await import("./casino.js");

const PLAYER = "member-wanda";
const RUNNER = "member-tadek";
const STAKE = 100_000;
const PARALLEL = 6;

const call = (method: string, path: string, body: object) =>
  handler({
    rawPath: `/v1${path}`,
    body: JSON.stringify(body),
    requestContext: { http: { method }, authorizer: { jwt: { claims: { sub: PLAYER } } } },
  } as never) as Promise<{ statusCode: number; body: string }>;

const balance = () => fakeTable.get({ PK: "GROUP#main", SK: `CHIPS#all#${PLAYER}` })?.balance;
const rows = (prefix: string) => [...fakeTable.items.values()].filter(item => String(item.SK).startsWith(prefix));

const games = [
  {
    name: "roulette",
    path: "/casino/all/bets",
    place: { bets: [{ type: "red", amount: STAKE }] },
    empty: { bets: [] },
    prefix: "BET#all#",
  },
  {
    name: "race",
    path: "/race/all/bets",
    place: { bets: [{ runnerId: RUNNER, amount: STAKE, kind: "win" }] },
    empty: { bets: [] },
    prefix: "RBET#all#",
  },
  { name: "rocket", path: "/rocket/all/bet", place: { amount: STAKE }, empty: { amount: 0 }, prefix: "RKBET#all#" },
];

beforeEach(async () => {
  fakeTable.items.clear();
  for (const [id, name] of [
    [PLAYER, "Wanda"],
    [RUNNER, "Tadek"],
  ] as const)
    fakeTable.set({
      PK: "GROUP#main",
      SK: `MEMBER#${id}`,
      kind: "MEMBER",
      id,
      name,
      login: id.slice(7),
      createdAt: "2026-01-01",
    });
  await new Casino("test").grant("all", PLAYER, STAKE);
});

describe.each(games)("$name: withdrawing a bet many times at once", game => {
  it("returns the stake exactly once", async () => {
    expect((await call("PUT", game.path, game.place)).statusCode).toBe(200);
    expect(balance()).toBe(0);
    expect(rows(game.prefix)).toHaveLength(1);

    const responses = await Promise.all(Array.from({ length: PARALLEL }, () => call("PUT", game.path, game.empty)));

    expect(responses.map(response => response.statusCode)).toEqual(Array(PARALLEL).fill(200));
    expect(balance()).toBe(STAKE);
    expect(rows(game.prefix)).toHaveLength(0);
  });

  it("never takes more than the balance when bets race each other", async () => {
    const responses = await Promise.all(Array.from({ length: PARALLEL }, () => call("PUT", game.path, game.place)));
    expect(responses.filter(response => response.statusCode === 200).length).toBeGreaterThan(0);
    expect(responses.every(response => [200, 409].includes(response.statusCode))).toBe(true);
    expect(balance()).toBe(0);
    expect(rows(game.prefix)).toHaveLength(1);

    await Promise.all(Array.from({ length: PARALLEL }, () => call("PUT", game.path, game.empty)));
    expect(balance()).toBe(STAKE);
  });
});

describe("a bet written by an older version of the app", () => {
  it("is withdrawn once even without a revision", async () => {
    const round = "r-legacy";
    fakeTable.set({ PK: "GROUP#main", SK: "ROUND#all", kind: "ROUND", roundId: round });
    fakeTable.set({
      PK: "GROUP#main",
      SK: `BET#all#${round}#${PLAYER}`,
      kind: "BET",
      memberId: PLAYER,
      bets: [{ type: "red", amount: 500 }],
      total: 500,
      ready: false,
    });
    const before = balance() as number;
    await Promise.all(Array.from({ length: PARALLEL }, () => call("PUT", "/casino/all/bets", { bets: [] })));
    expect(balance()).toBe(before + 500);
  });
});

describe("a bet against a round that has just moved on", () => {
  it("does not refund a bet the spin already settled", async () => {
    const casino = new Casino("test");
    expect((await call("PUT", "/casino/all/bets", { bets: [{ type: "red", amount: 1000 }] })).statusCode).toBe(200);
    const round = fakeTable.get({ PK: "GROUP#main", SK: "ROUND#all" })!.roundId;
    fakeTable.beforeSend = command => {
      if (command === "TransactWriteCommand")
        fakeTable.set({ PK: "GROUP#main", SK: "ROUND#all", kind: "ROUND", roundId: `${round}-next` });
    };
    await expect(casino.placeBets("all", PLAYER, [])).rejects.toMatchObject({ code: "table_busy" });
    fakeTable.beforeSend = null;
    expect(balance()).toBe(STAKE - 1000);
  });
});
