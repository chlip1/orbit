import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  type Item = Record<string, unknown> & { PK: string; SK: string };
  const items = new Map<string, Item>();
  const calls: { command: string; pk: string | undefined; input: Record<string, unknown> }[] = [];
  const ledgerCalls: string[] = [];
  const keyOf = (pk: string, sk: string) => `${pk}\u0000${sk}`;

  function partitionOf(input: Record<string, unknown>): string | undefined {
    const key = input.Key as { PK?: string } | undefined;
    const item = input.Item as { PK?: string } | undefined;
    const values = input.ExpressionAttributeValues as Record<string, unknown> | undefined;
    return key?.PK ?? item?.PK ?? (values?.[":pk"] as string | undefined);
  }

  function conditionFails(condition: unknown, existing: Item | undefined): boolean {
    if (typeof condition !== "string") return false;
    if (condition.startsWith("attribute_not_exists(SK)")) return existing !== undefined;
    if (condition.startsWith("attribute_exists(SK)")) return existing === undefined;
    return false;
  }

  const conditionalFailure = () =>
    Object.assign(new Error("The conditional request failed"), { name: "ConditionalCheckFailedException" });

  async function send(command: { constructor: { name: string }; input: Record<string, unknown> }) {
    const name = command.constructor.name;
    const input = command.input;
    const pk = partitionOf(input);
    calls.push({ command: name, pk, input });
    if (name === "QueryCommand") {
      const values = input.ExpressionAttributeValues as Record<string, string>;
      const prefix = values[":prefix"] ?? "";
      const found = [...items.values()].filter(item => item.PK === pk && item.SK.startsWith(prefix));
      found.sort((left, right) => left.SK.localeCompare(right.SK));
      if (input.ScanIndexForward === false) found.reverse();
      return { Items: structuredClone(found) };
    }
    if (name === "GetCommand") {
      const key = input.Key as { PK: string; SK: string };
      const item = items.get(keyOf(key.PK, key.SK));
      return { Item: item ? structuredClone(item) : undefined };
    }
    if (name === "PutCommand") {
      const item = input.Item as Item;
      if (conditionFails(input.ConditionExpression, items.get(keyOf(item.PK, item.SK)))) throw conditionalFailure();
      items.set(keyOf(item.PK, item.SK), structuredClone(item));
      return {};
    }
    if (name === "UpdateCommand") {
      const key = input.Key as { PK: string; SK: string };
      const existing = items.get(keyOf(key.PK, key.SK));
      if (conditionFails(input.ConditionExpression ?? "attribute_exists(SK)", existing)) throw conditionalFailure();
      const names = input.ExpressionAttributeNames as Record<string, string>;
      const values = input.ExpressionAttributeValues as Record<string, unknown>;
      const next: Item = { ...(existing ?? key), ...structuredClone(existing ?? {}) } as Item;
      for (const [alias, attribute] of Object.entries(names)) {
        const value = values[alias.replace("#", ":")];
        if (alias.startsWith("#s") && value !== undefined) next[attribute] = value;
        if (alias.startsWith("#r")) delete next[attribute];
      }
      items.set(keyOf(key.PK, key.SK), next);
      return { Attributes: structuredClone(next) };
    }
    if (name === "DeleteCommand") {
      const key = input.Key as { PK: string; SK: string };
      const existing = items.get(keyOf(key.PK, key.SK));
      if (conditionFails(input.ConditionExpression, existing)) throw conditionalFailure();
      items.delete(keyOf(key.PK, key.SK));
      return {};
    }
    throw new Error(`Unexpected DynamoDB command in the journal: ${name}`);
  }

  function seed(item: Item) {
    items.set(keyOf(item.PK, item.SK), item);
  }

  return { items, calls, ledgerCalls, send, seed };
});

vi.mock("@/journal/common/dynamo/documentClient", () => ({ documentClient: () => ({ send: fake.send }) }));

vi.mock("../store.js", () => ({
  Store: class {
    constructor(readonly table: string) {}
    async snapshot() {
      fake.ledgerCalls.push("snapshot");
      throw new Error("the ledger store must not be used by the journal");
    }
    async memberIds() {
      fake.ledgerCalls.push("memberIds");
      throw new Error("the ledger store must not be used by the journal");
    }
    async get() {
      fake.ledgerCalls.push("get");
      throw new Error("the ledger store must not be used by the journal");
    }
    async put() {
      fake.ledgerCalls.push("put");
      throw new Error("the ledger store must not be used by the journal");
    }
    async remove() {
      fake.ledgerCalls.push("remove");
      throw new Error("the ledger store must not be used by the journal");
    }
  },
}));

process.env.TABLE_NAME = process.env.TABLE_NAME || "orbit-data-test";
process.env.LOG_LEVEL = "error";

const { handler } = await import("../handler.js");
const { journalRoutes } = await import("./index");
const { matchRoute, splitPath } = await import("./common");

const ME = "me-0000";
const OTHER = "other-1111";
const TODAY = "2026-12-20";
const WEEK = "2026-12-14";
const SECRET = "secret-of-someone-else";

type Response = { statusCode: number; body?: string };

function request(method: string, path: string, options: { sub?: string; groups?: unknown; body?: unknown } = {}) {
  const [rawPath, rawQuery = ""] = path.split("?");
  const query = Object.fromEntries(new URLSearchParams(rawQuery));
  const claims: Record<string, unknown> = { sub: options.sub ?? ME };
  if (options.groups !== undefined) claims["cognito:groups"] = options.groups;
  return {
    version: "2.0",
    rawPath,
    rawQueryString: rawQuery,
    queryStringParameters: rawQuery ? query : undefined,
    requestContext: { http: { method, path: rawPath }, authorizer: { jwt: { claims } } },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  };
}

async function call(method: string, path: string, options: { sub?: string; groups?: unknown; body?: unknown } = {}) {
  return (await handler(request(method, path, options) as never)) as Response;
}

function seedForeignData() {
  const foreign = [
    {
      PK: `U#${OTHER}`,
      SK: "TODO#t-shared",
      id: "t-shared",
      text: SECRET,
      done: false,
      createdAt: "2026-12-01T08:00:00.000Z",
    },
    {
      PK: `U#${OTHER}`,
      SK: "HABIT#h-shared",
      id: "h-shared",
      name: SECRET,
      versions: [{ from: "2026-12-01", cadence: "daily" }],
      createdAt: "2026-12-01T08:00:00.000Z",
    },
    { PK: `U#${OTHER}`, SK: `LOG#${TODAY}`, date: TODAY, habitIds: ["h-shared"] },
    {
      PK: `U#${OTHER}`,
      SK: "NOTE#2026-12-01T08:00:00.000Z#n-shared",
      id: "n-shared",
      text: SECRET,
      day: "2026-12-01",
      createdAt: "2026-12-01T08:00:00.000Z",
    },
    {
      PK: `U#${OTHER}`,
      SK: `GOAL#${WEEK}#g-shared`,
      id: "g-shared",
      week: WEEK,
      text: SECRET,
      done: false,
      createdAt: "2026-12-14T08:00:00.000Z",
    },
    {
      PK: `U#${OTHER}`,
      SK: "EVENT#e-shared",
      id: "e-shared",
      title: SECRET,
      date: TODAY,
      time: "09:00",
      durationMin: 60,
      createdAt: "2026-12-01T08:00:00.000Z",
    },
    {
      PK: `U#${OTHER}`,
      SK: `WORKOUT#${TODAY}`,
      date: TODAY,
      plan: SECRET,
      exercises: [],
      updatedAt: "2026-12-20T08:00:00.000Z",
    },
    {
      PK: "GROUP#main",
      SK: `MEMBER#${ME}`,
      kind: "MEMBER",
      id: ME,
      name: SECRET,
      login: "me",
      photoKey: null,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    { PK: "GROUP#main", SK: "EXPENSE#x1", kind: "EXPENSE", id: "x1", title: SECRET, amountCents: 1000 },
    {
      PK: "GROUP#main",
      SK: "TODO#t-shared",
      id: "t-shared",
      text: SECRET,
      done: false,
      createdAt: "2026-12-01T08:00:00.000Z",
    },
  ];
  for (const item of foreign) fake.seed({ ...item, rev: 0 });
}

const foreignSnapshot = () =>
  JSON.stringify(
    [...fake.items.values()]
      .filter(item => item.PK !== `U#${ME}`)
      .sort((left, right) => `${left.PK}${left.SK}`.localeCompare(`${right.PK}${right.SK}`)),
  );

const SCENARIO: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/v1/me" },
  { method: "GET", path: "/v1/todos" },
  { method: "POST", path: "/v1/todos", body: { text: "Mine", plannedFor: TODAY, userId: OTHER, PK: `U#${OTHER}` } },
  { method: "PATCH", path: "/v1/todos/t-shared", body: { done: true, userId: OTHER } },
  { method: "DELETE", path: "/v1/todos/t-shared" },
  { method: "GET", path: "/v1/habits" },
  { method: "POST", path: "/v1/habits", body: { name: "Mine", cadence: "daily", userId: OTHER } },
  { method: "PATCH", path: "/v1/habits/h-shared", body: { name: "Taken over" } },
  { method: "DELETE", path: "/v1/habits/h-shared?force=1" },
  { method: "GET", path: "/v1/habits/log" },
  { method: "PUT", path: `/v1/habits/log/${TODAY}`, body: { habitIds: ["h-shared"] } },
  { method: "GET", path: "/v1/notes?q=secret" },
  { method: "POST", path: "/v1/notes", body: { text: "Mine", day: TODAY, PK: "GROUP#main" } },
  { method: "PATCH", path: "/v1/notes/n-shared", body: { text: "Taken over" } },
  { method: "DELETE", path: "/v1/notes/n-shared" },
  { method: "GET", path: `/v1/goals?week=${WEEK}` },
  { method: "POST", path: "/v1/goals", body: { week: WEEK, text: "Mine" } },
  { method: "PATCH", path: "/v1/goals/g-shared", body: { done: true } },
  { method: "DELETE", path: "/v1/goals/g-shared" },
  { method: "GET", path: "/v1/events" },
  { method: "POST", path: "/v1/events", body: { title: "Mine", date: TODAY, time: "10:00" } },
  { method: "PATCH", path: "/v1/events/e-shared", body: { title: "Taken over" } },
  { method: "DELETE", path: "/v1/events/e-shared" },
  { method: "GET", path: "/v1/workouts" },
  { method: "PUT", path: `/v1/workouts/${TODAY}`, body: { plan: "upper-a", exercises: [] } },
  { method: "DELETE", path: `/v1/workouts/${TODAY}` },
];

beforeEach(() => {
  fake.items.clear();
  fake.calls.length = 0;
  fake.ledgerCalls.length = 0;
  seedForeignData();
});

describe("journal isolation", () => {
  it("covers every journal route in the scenario", () => {
    const covered = new Set(
      SCENARIO.map(step => {
        const match = matchRoute(journalRoutes, step.method, splitPath(step.path.split("?")[0]!).slice(1));
        return match
          ? `${match.route.method} /${match.route.segments.join("/")}`
          : `unmatched ${step.method} ${step.path}`;
      }),
    );
    const all = journalRoutes.map(route => `${route.method} /${route.segments.join("/")}`);
    expect([...covered].filter(entry => entry.startsWith("unmatched"))).toEqual([]);
    expect(all.filter(entry => !covered.has(entry))).toEqual([]);
  });

  it("touches only the caller's U# partition on every route", async () => {
    const before = foreignSnapshot();
    for (const step of SCENARIO) {
      const callsBefore = fake.calls.length;
      const response = await call(step.method, step.path, { groups: "[workouts]", body: step.body });
      expect(response.statusCode, `${step.method} ${step.path}`).toBeLessThan(500);
      expect(response.body ?? "", `${step.method} ${step.path}`).not.toContain(SECRET);
      if (step.path !== "/v1/me")
        expect(fake.calls.length, `${step.method} ${step.path} reached the table`).toBeGreaterThan(callsBefore);
    }
    const partitions = new Set(fake.calls.map(entry => entry.pk));
    expect([...partitions]).toEqual([`U#${ME}`]);
    expect(fake.calls.some(entry => String(entry.pk).startsWith("GROUP#"))).toBe(false);
    expect(fake.ledgerCalls).toEqual([]);
    expect(foreignSnapshot()).toBe(before);
  });

  it("treats another user's ids as missing instead of reaching into their partition", async () => {
    expect((await call("PATCH", "/v1/todos/t-shared", { body: { done: true } })).statusCode).toBe(404);
    expect((await call("DELETE", "/v1/notes/n-shared")).statusCode).toBe(404);
    expect((await call("PATCH", "/v1/goals/g-shared", { body: { done: true } })).statusCode).toBe(404);
    expect((await call("DELETE", "/v1/events/e-shared")).statusCode).toBe(404);
  });

  it("keeps two accounts apart", async () => {
    const created = await call("POST", "/v1/todos", { body: { text: "Only mine" } });
    expect(created.statusCode).toBe(201);
    const theirs = await call("GET", "/v1/todos", { sub: OTHER });
    const mine = await call("GET", "/v1/todos");
    expect(theirs.body).not.toContain("Only mine");
    expect(theirs.body).toContain(SECRET);
    expect(mine.body).toContain("Only mine");
    expect(mine.body).not.toContain(SECRET);
  });

  it("ignores user ids and keys smuggled in the body", async () => {
    await call("POST", "/v1/notes", { body: { text: "Smuggled", userId: OTHER, PK: `U#${OTHER}`, SK: "NOTE#x" } });
    const stored = [...fake.items.values()].find(item => item.text === "Smuggled");
    expect(stored?.PK).toBe(`U#${ME}`);
    expect(stored?.SK).not.toBe("NOTE#x");
  });
});

describe("journal gate", () => {
  it("rejects a request without a subject before the table", async () => {
    const response = (await handler({
      rawPath: "/v1/todos",
      requestContext: { http: { method: "GET" } },
    } as never)) as Response;
    expect(response.statusCode).toBe(401);
    expect(JSON.parse(response.body ?? "{}")).toEqual({ errorMessage: "Missing token subject." });
    expect(fake.calls).toEqual([]);
  });

  it("keeps workouts behind the workouts group", async () => {
    expect((await call("GET", "/v1/workouts")).statusCode).toBe(403);
    expect((await call("GET", "/v1/workouts", { groups: "[admins]" })).statusCode).toBe(403);
    expect(fake.calls).toEqual([]);
    expect((await call("GET", "/v1/workouts", { groups: "[admins workouts]" })).statusCode).toBe(200);
    expect((await call("GET", "/v1/workouts", { groups: ["workouts"] })).statusCode).toBe(200);
  });

  it("lists features from the groups claim", async () => {
    const withGroup = await call("GET", "/v1/me", { groups: "[workouts]" });
    const without = await call("GET", "/v1/me");
    expect(JSON.parse(withGroup.body ?? "{}")).toEqual({ features: ["workouts"] });
    expect(JSON.parse(without.body ?? "{}")).toEqual({ features: [] });
  });

  it("does not need a ledger profile", async () => {
    const response = await call("GET", "/v1/habits", { sub: "journal-only" });
    expect(response.statusCode).toBe(200);
    expect(fake.ledgerCalls).toEqual([]);
  });

  it("answers journal errors in the journal format", async () => {
    const response = await call("POST", "/v1/todos", { body: { text: "" } });
    expect(response.statusCode).toBe(400);
    expect(JSON.parse(response.body ?? "{}")).toHaveProperty("errorMessage");
  });
});
