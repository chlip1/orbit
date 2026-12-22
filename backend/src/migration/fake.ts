import { createHash } from "node:crypto";
import type { Config, Overrides } from "./config.js";
import type { Io, Item, Key, PoolUser, StoredObject } from "./io.js";

type Stored = StoredObject & { etag: string };

const id = (key: Key) => `${key.PK}\u0000${key.SK}`;
const etagOf = (body: Uint8Array) => `"${createHash("md5").update(body).digest("hex")}"`;

export type Fake = {
  io: Io;
  tables: Map<string, Map<string, Item>>;
  buckets: Map<string, Map<string, Stored>>;
  pools: Map<string, PoolUser[]>;
  writes: { op: string; where: string }[];
  beforePut: { hook: ((table: string, item: Item) => void) | null };
  items: (table: string) => Item[];
};

export function fakeAws(seed: {
  tables: Record<string, Item[]>;
  buckets: Record<string, Record<string, string>>;
  pools: Record<string, PoolUser[]>;
}): Fake {
  const tables = new Map(
    Object.entries(seed.tables).map(([name, items]) => [
      name,
      new Map(items.map(item => [id(item), structuredClone(item)])),
    ]),
  );
  const buckets: Map<string, Map<string, Stored>> = new Map(
    Object.entries(seed.buckets).map(([name, objects]) => [
      name,
      new Map(
        Object.entries(objects).map(([key, content]) => {
          const body = new TextEncoder().encode(content);
          return [
            key,
            {
              body: body as Uint8Array,
              contentType: "image/jpeg",
              cacheControl: "public,max-age=31536000,immutable",
              etag: etagOf(body),
            },
          ];
        }),
      ),
    ]),
  );
  const pools = new Map(Object.entries(seed.pools));
  const writes: Fake["writes"] = [];
  const beforePut: Fake["beforePut"] = { hook: null };
  const table = (name: string) => {
    const found = tables.get(name);
    if (!found) throw new Error(`ResourceNotFoundException: ${name}`);
    return found;
  };
  const bucket = (name: string) => {
    const found = buckets.get(name);
    if (!found) throw new Error(`NoSuchBucket: ${name}`);
    return found;
  };
  const io: Io = {
    scan: async name => structuredClone([...table(name).values()]),
    query: async (name, partition) => structuredClone([...table(name).values()].filter(item => item.PK === partition)),
    get: async (name, key) => structuredClone(table(name).get(id(key)) ?? null),
    putIfAbsent: async (name, item) => {
      beforePut.hook?.(name, item);
      writes.push({ op: "put", where: name });
      if (table(name).has(id(item))) return false;
      table(name).set(id(item), structuredClone(item));
      return true;
    },
    deleteIfPresent: async (name, key) => {
      writes.push({ op: "delete", where: name });
      return table(name).delete(id(key));
    },
    listObjects: async name =>
      [...bucket(name)].map(([key, object]) => ({ key, size: object.body.byteLength, etag: object.etag })),
    headObject: async (name, key) => {
      const object = bucket(name).get(key);
      return object ? { key, size: object.body.byteLength, etag: object.etag } : null;
    },
    getObject: async (name, key) => {
      const object = bucket(name).get(key);
      if (!object) throw new Error("NoSuchKey");
      return { body: object.body.slice(), contentType: object.contentType, cacheControl: object.cacheControl };
    },
    putObjectIfAbsent: async (name, key, object) => {
      writes.push({ op: "putObject", where: name });
      if (bucket(name).has(key)) return null;
      const etag = etagOf(object.body);
      bucket(name).set(key, { ...object, etag });
      return etag;
    },
    deleteObject: async (name, key) => {
      writes.push({ op: "deleteObject", where: name });
      bucket(name).delete(key);
    },
    listUsers: async pool => structuredClone(pools.get(pool) ?? []),
  };
  return { io, tables, buckets, pools, writes, beforePut, items: name => [...table(name).values()] };
}

export const config: Config = {
  region: "eu-central-1",
  profile: "default",
  sources: {
    ledger: { table: "old-ledger", userPool: "pool-ledger", mediaBucket: "old-media" },
    journal: { table: "old-journal", userPool: "pool-journal" },
  },
  target: { table: "new-data", userPool: "pool-new", mediaBucket: "new-media" },
};

export const SUB = {
  lukaszLedger: "11111111-1111-4111-8111-111111111111",
  broniaLedger: "22222222-2222-4222-8222-222222222222",
  testLedger: "33333333-3333-4333-8333-333333333333",
  lukaszJournal: "44444444-4444-4444-8444-444444444444",
  broniaJournal: "55555555-5555-4555-8555-555555555555",
  lukaszNew: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  broniaNew: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
} as const;

export const ORPHAN = "mietek-legacy-01";
export const PRIVATE = ["Kupić prezent dla Broni", "Notatka tylko dla mnie", "Bronia: wizyta u lekarza"];

const user = (username: string, sub: string, name: string | null = null, email: string | null = null): PoolUser => ({
  username,
  sub,
  name,
  email,
  enabled: true,
  status: "CONFIRMED",
});

const L = SUB.lukaszLedger;
const A = SUB.broniaLedger;
const crew = "GROUP#main";

export function ledgerSeed(): Item[] {
  return [
    {
      PK: crew,
      SK: `MEMBER#${L}`,
      kind: "MEMBER",
      id: L,
      login: "lukasz",
      name: "Łukasz",
      photoKey: `media/${L}/p1.jpg`,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    {
      PK: crew,
      SK: `MEMBER#${A}`,
      kind: "MEMBER",
      id: A,
      login: "bronia",
      name: "Bronia",
      photoKey: `media/${A}/a1.jpg`,
      createdAt: "2026-01-02T00:00:00.000Z",
    },
    {
      PK: crew,
      SK: `MEMBER#${ORPHAN}`,
      kind: "MEMBER",
      id: ORPHAN,
      name: "Mietek",
      photoKey: null,
      createdAt: "2025-12-01T00:00:00.000Z",
    },
    {
      PK: crew,
      SK: "BASKET#basket-0001",
      kind: "BASKET",
      id: "basket-0001",
      name: "Mazury",
      memberIds: [L, A],
      createdBy: L,
      createdAt: "2026-02-01T00:00:00.000Z",
    },
    {
      PK: crew,
      SK: "EXPENSE#expense-0001",
      kind: "EXPENSE",
      id: "expense-0001",
      title: "Pizza",
      amountCents: 9000,
      payerId: A,
      date: "2026-02-02",
      category: "food",
      splitMode: "equal",
      shares: [
        { memberId: L, amountCents: 3000 },
        { memberId: A, amountCents: 3000 },
        { memberId: ORPHAN, amountCents: 3000 },
      ],
      receiptKey: `media/receipts/${A}/r1.jpg`,
      basketId: null,
      disputes: [{ memberId: L, reason: "nie jadłem", at: "2026-02-03T00:00:00.000Z" }],
      createdBy: A,
      createdAt: "2026-02-02T00:00:00.000Z",
      updatedAt: null,
      updatedBy: null,
    },
    {
      PK: crew,
      SK: "PAYMENT#payment-0001",
      kind: "PAYMENT",
      id: "payment-0001",
      fromId: L,
      toId: A,
      amountCents: 3000,
      date: "2026-02-04",
      proofKey: `media/receipts/${L}/t1.jpg`,
      basketId: "basket-0001",
      status: "confirmed",
      confirmedAt: "2026-02-04T00:00:00.000Z",
      createdBy: L,
      createdAt: "2026-02-04T00:00:00.000Z",
    },
    {
      PK: crew,
      SK: "COMMENT#comment-0001",
      kind: "COMMENT",
      id: "comment-0001",
      subjectKind: "expense",
      subjectId: "expense-0001",
      text: "serio?",
      basketId: null,
      authorId: A,
      at: "2026-02-03T00:00:00.000Z",
    },
    { PK: crew, SK: "TRIP#basket-0001", kind: "TRIP", id: "basket-0001", content: { stay: "Domek", people: [L, A] } },
    {
      PK: crew,
      SK: "LOG#2026-02-04T00:00:00.000Z_x",
      kind: "LOG",
      id: "2026-02-04T00:00:00.000Z_x",
      at: "2026-02-04T00:00:00.000Z",
      actorId: L,
      action: "payment.create",
      subjectId: "payment-0001",
      fromId: L,
      toId: A,
      basketId: "basket-0001",
    },
    {
      PK: crew,
      SK: `CHIPS#all#${L}`,
      kind: "CHIPS",
      memberId: L,
      balance: 1200,
      wagered: 300,
      won: 500,
      spins: 4,
      biggestWin: 200,
      lastBailout: null,
    },
    {
      PK: crew,
      SK: `CHIPS#basket-0001#${A}`,
      kind: "CHIPS",
      memberId: A,
      balance: 800,
      wagered: 0,
      won: 0,
      spins: 0,
      biggestWin: 0,
      lastBailout: null,
    },
    {
      PK: crew,
      SK: "SPIN#all#2026-02-05_s",
      kind: "SPIN",
      id: "2026-02-05_s",
      at: "2026-02-05",
      number: 17,
      results: [{ memberId: L, staked: 100, returned: 0 }],
    },
    {
      PK: crew,
      SK: "BJ#all",
      kind: "BJ",
      version: 3,
      phase: "betting",
      seats: [{ memberId: A, bet: 10, ready: false, hands: [] }],
      last: null,
    },
    {
      PK: crew,
      SK: "WHEEL#all#2026-02-06_w",
      kind: "WHEEL",
      id: "2026-02-06_w",
      actorId: L,
      participants: [L, A],
      winner: A,
      expenseId: null,
      amountCents: null,
    },
    { PK: crew, SK: `PRES#all#casino#${L}`, kind: "PRES", memberId: L, at: 1 },
    { PK: crew, SK: "WSC#conn-1", kind: "WSC", connectionId: "conn-1", memberId: A, room: null, at: 1, expiresAt: 2 },
  ];
}

export function journalSeed(): Item[] {
  const lj = `U#${SUB.lukaszJournal}`;
  const aj = `U#${SUB.broniaJournal}`;
  return [
    { PK: lj, SK: "TODO#todo-1", id: "todo-1", text: PRIVATE[0], done: false, rev: 1 },
    { PK: lj, SK: "HABIT#habit-1", id: "habit-1", name: "Czytanie", rev: 0 },
    { PK: lj, SK: "LOG#2026-12-20", date: "2026-12-20", habitIds: new Set(["habit-1"]), rev: 1 },
    { PK: lj, SK: "NOTE#2026-12-20T08:00:00.000Z#note-1", id: "note-1", text: PRIVATE[1], rev: 0 },
    { PK: lj, SK: "WORKOUT#2026-12-19", date: "2026-12-19", exercises: [], rev: 0 },
    { PK: aj, SK: "TODO#todo-2", id: "todo-2", text: PRIVATE[2], owner: SUB.broniaJournal, rev: 0 },
  ];
}

export function seed() {
  return {
    tables: {
      [config.sources.ledger.table]: ledgerSeed(),
      [config.sources.journal.table]: journalSeed(),
      [config.target.table]: [
        {
          PK: "GROUP#main",
          SK: `MEMBER#${SUB.lukaszNew}`,
          kind: "MEMBER",
          id: SUB.lukaszNew,
          login: "lukasz",
          name: "Łukasz",
          photoKey: null,
          createdAt: "2026-12-20T00:00:00.000Z",
        },
      ] as Item[],
    },
    buckets: {
      [config.sources.ledger.mediaBucket]: {
        [`media/${L}/p1.jpg`]: "jpeg-lukasz",
        [`media/${A}/a1.jpg`]: "jpeg-bronia",
        [`media/receipts/${A}/r1.jpg`]: "jpeg-receipt",
        [`media/receipts/${L}/t1.jpg`]: "jpeg-transfer",
      },
      [config.target.mediaBucket]: {},
    },
    pools: {
      [config.sources.ledger.userPool]: [user("lukasz", L), user("bronia", A), user("test", SUB.testLedger)],
      [config.sources.journal.userPool]: [
        user("lukasz", SUB.lukaszJournal),
        user(SUB.broniaJournal, SUB.broniaJournal, null, "bronia@example.com"),
      ],
      [config.target.userPool]: [user("lukasz", SUB.lukaszNew), user("bronia", SUB.broniaNew)],
    },
  };
}

export const overrides: Overrides = { ledger: {}, journal: { "bronia@example.com": "bronia" } };

export const oldSubs = [SUB.lukaszLedger, SUB.broniaLedger, SUB.testLedger, SUB.lukaszJournal, SUB.broniaJournal];
