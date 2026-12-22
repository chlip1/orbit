import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apply, type ManifestEntry } from "./apply.js";
import { mapAccounts } from "./accounts.js";
import { configSchema } from "./config.js";
import { configPath, main } from "./cli.js";
import { config, fakeAws, oldSubs, ORPHAN, overrides, PRIVATE, seed, SUB } from "./fake.js";
import { guard, ReadOnlyViolation, type Item } from "./io.js";
import { buildPlan, collect } from "./plan.js";
import { referencedIds, rewriter } from "./rewrite.js";
import { undo } from "./undo.js";
import { verify } from "./verify.js";

const quiet = () => {};

async function planned(fake = fakeAws(seed()), with_ = overrides) {
  return { fake, ...buildPlan(await collect(fake.io, config, with_), config, with_) };
}

async function applied() {
  const { fake, plan } = await planned();
  const manifest: ManifestEntry[] = [];
  const result = await apply({
    io: fake.io,
    config,
    overrides,
    plan,
    record: entry => manifest.push(entry),
    log: quiet,
  });
  return { fake, plan, manifest, result };
}

describe("rewriter", () => {
  it("replaces ids in values, keys, nested lists, sets and inside longer strings, in one pass", () => {
    const rewrite = rewriter(
      new Map([
        ["a-1", "b-1"],
        ["b-1", "c-1"],
      ]),
    );
    expect(
      rewrite({
        SK: "CHIPS#all#a-1",
        list: ["a-1", { who: "a-1" }],
        set: new Set(["a-1"]),
        "a-1": 3,
        key: "media/a-1/x.jpg",
        other: "b-1",
      }),
    ).toEqual({
      SK: "CHIPS#all#b-1",
      list: ["b-1", { who: "b-1" }],
      set: new Set(["b-1"]),
      "b-1": 3,
      key: "media/b-1/x.jpg",
      other: "c-1",
    });
  });

  it("finds references anywhere", () => {
    expect([...referencedIds({ deep: [{ k: new Set(["x a-1 y"]) }] }, ["a-1", "z"])]).toEqual(["a-1"]);
  });
});

describe("config", () => {
  it("refuses a target that is also a source", () => {
    const broken = { ...config, target: { ...config.target, table: config.sources.ledger.table } };
    expect(() => configSchema.parse(broken)).toThrow(/target table/);
  });
});

describe("accounts", () => {
  it("lists who has to be created, by old login and an override", () => {
    const pools = seed().pools;
    const accounts = mapAccounts({
      ledgerUsers: pools[config.sources.ledger.userPool]!,
      journalUsers: pools[config.sources.journal.userPool]!,
      targetUsers: [pools[config.target.userPool]![0]!],
      members: [
        { id: SUB.lukaszLedger, name: "Łukasz" },
        { id: SUB.broniaLedger, name: "Bronia" },
      ],
      journalOwners: [SUB.lukaszJournal, SUB.broniaJournal],
      overrides,
    });
    expect(accounts.toCreate).toEqual([{ login: "bronia", name: "Bronia" }]);
    expect(accounts.problems.join()).toMatch(/1 account\(s\) missing/);
    expect(accounts.rows.find(row => row.oldLogin === "test")?.status).toBe("unused");
  });

  it("keeps a ledger member set to null and skips a journal set to null", () => {
    const pools = seed().pools;
    const accounts = mapAccounts({
      ledgerUsers: pools[config.sources.ledger.userPool]!,
      journalUsers: pools[config.sources.journal.userPool]!,
      targetUsers: pools[config.target.userPool]!,
      members: [{ id: SUB.broniaLedger, name: "Bronia" }],
      journalOwners: [SUB.broniaJournal],
      overrides: { ledger: { bronia: null }, journal: { [SUB.broniaJournal]: null } },
    });
    expect(accounts.ledger.size).toBe(0);
    expect(accounts.journal.size).toBe(0);
    expect(accounts.keptIds.has(SUB.broniaLedger)).toBe(true);
    expect(accounts.problems).toEqual([]);
  });

  it("asks for a mapping when the old login is an e-mail and never prints the full address", async () => {
    const root = mkdtempSync(join(tmpdir(), "orbit-migration-"));
    writeFileSync(join(root, "migration.config.json"), JSON.stringify(config));
    const lines: string[] = [];
    expect(await main(["plan"], { root, makeIo: () => fakeAws(seed()).io, log: line => lines.push(line) })).toBe(1);
    const output = lines.join("\n");
    expect(output).toMatch(/journal account b\*\*\*@example\.com signs in with an e-mail/);
    expect(output).not.toContain("bronia@example.com");
  });

  it("merges two journals into one account only when both are named in the accounts file", async () => {
    const data = seed();
    data.pools[config.sources.journal.userPool]!.push({
      username: "stary",
      sub: "66666666-6666-4666-8666-666666666666",
      name: null,
      email: null,
      enabled: true,
      status: "CONFIRMED",
    });
    data.tables[config.sources.journal.table]!.push({
      PK: "U#66666666-6666-4666-8666-666666666666",
      SK: "TODO#old-1",
      id: "old-1",
      text: "x",
    });
    const implicit = await planned(fakeAws(structuredClone(data)), {
      ledger: {},
      journal: { "bronia@example.com": "bronia", stary: "lukasz", lukasz: "lukasz" },
    });
    expect(implicit.plan.problems).toEqual([]);
    expect(implicit.plan.warnings.join()).toMatch(/2 old journals are merged into lukasz/);
    const unnamed = await planned(fakeAws(structuredClone(data)), {
      ledger: {},
      journal: { "bronia@example.com": "bronia", stary: "lukasz" },
    });
    expect(unnamed.plan.problems.join()).toMatch(/same new account lukasz/);
    data.tables[config.sources.journal.table]!.push({
      PK: "U#66666666-6666-4666-8666-666666666666",
      SK: "LOG#2026-12-20",
      date: "2026-12-20",
    });
    const clash = await planned(fakeAws(data), {
      ledger: {},
      journal: { "bronia@example.com": "bronia", stary: "lukasz", lukasz: "lukasz" },
    });
    expect(clash.plan.problems.join()).toMatch(/two source items land on the same key in journal lukasz LOG#/);
  });

  it("refuses two old accounts merged into one new account", () => {
    const pools = seed().pools;
    const accounts = mapAccounts({
      ledgerUsers: pools[config.sources.ledger.userPool]!,
      journalUsers: [],
      targetUsers: pools[config.target.userPool]!,
      members: [
        { id: SUB.lukaszLedger, name: null },
        { id: SUB.broniaLedger, name: null },
      ],
      journalOwners: [],
      overrides: { ledger: { bronia: "lukasz" }, journal: {} },
    });
    expect(accounts.problems.join()).toMatch(/same new account/);
  });
});

describe("plan (dry run)", () => {
  it("writes nothing and reports counts per prefix", async () => {
    const { fake, plan } = await planned();
    expect(fake.writes).toEqual([]);
    expect(plan.problems).toEqual([]);
    expect(plan.source["ledger EXPENSE#"]).toMatchObject({ count: 1 });
    expect(plan.expected["journal lukasz TODO#"]).toMatchObject({ count: 1 });
    expect(plan.expected["journal bronia TODO#"]).toMatchObject({ count: 1 });
    expect(plan.expected["media receipt"]).toMatchObject({ count: 2 });
    expect(plan.skipped).toEqual({
      "ledger PRES# (live connection or presence)": 1,
      "ledger WSC# (live connection or presence)": 1,
    });
    expect(plan.writes).toHaveLength(13 + 6);
  });

  it("rewrites every reference: shares, payments, groups, log, comments, trips, game balances and media keys", async () => {
    const { items, plan } = await planned();
    const all = [...items.values()];
    for (const item of all) expect([...referencedIds(item, oldSubs)]).toEqual([]);
    const sks = all.map(item => item.SK);
    expect(sks).toContain(`CHIPS#all#${SUB.lukaszNew}`);
    expect(sks).toContain(`CHIPS#basket-0001#${SUB.broniaNew}`);
    expect(sks).toContain(`MEMBER#${SUB.broniaNew}`);
    const expense = all.find(item => item.SK === "EXPENSE#expense-0001")!;
    expect(expense.payerId).toBe(SUB.broniaNew);
    expect(expense.receiptKey).toBe(`media/receipts/${SUB.broniaNew}/r1.jpg`);
    expect((expense.shares as { memberId: string }[]).map(share => share.memberId)).toEqual([
      SUB.lukaszNew,
      SUB.broniaNew,
      ORPHAN,
    ]);
    expect(all.find(item => item.SK === "BASKET#basket-0001")!.memberIds).toEqual([SUB.lukaszNew, SUB.broniaNew]);
    expect(plan.media.map(object => object.to).sort()).toEqual(
      [
        `media/${SUB.lukaszNew}/p1.jpg`,
        `media/${SUB.broniaNew}/a1.jpg`,
        `media/receipts/${SUB.broniaNew}/r1.jpg`,
        `media/receipts/${SUB.lukaszNew}/t1.jpg`,
      ].sort(),
    );
  });

  it("keeps the crew profile that add-user already wrote and warns", async () => {
    const { plan } = await planned();
    expect(plan.kept).toEqual(["lukasz"]);
    expect(plan.writes.some(write => write.SK === `MEMBER#${SUB.lukaszNew}`)).toBe(false);
    expect(plan.warnings.join()).toMatch(/kept as is/);
  });

  it("blocks unknown types in both tables and unknown media keys", async () => {
    const data = seed();
    data.tables[config.sources.ledger.table]!.push(
      { PK: "GROUP#main", SK: "FOO#1", kind: "FOO" },
      { PK: `U#${SUB.lukaszLedger}`, SK: "TODO#x" },
    );
    data.tables[config.sources.journal.table]!.push(
      { PK: `U#${SUB.lukaszJournal}`, SK: "SECRET#1" },
      { PK: "GROUP#main", SK: "TODO#y" },
    );
    data.buckets[config.sources.ledger.mediaBucket]!["exports/all.csv"] = "x";
    const { plan } = await planned(fakeAws(data));
    const text = plan.problems.join("\n");
    expect(text).toMatch(/unknown sort key prefix FOO#/);
    expect(text).toMatch(/U#<sub> in the ledger table/);
    expect(text).toMatch(/unknown sort key prefix SECRET#/);
    expect(text).toMatch(/GROUP#main in the journal table/);
    expect(text).toMatch(/unknown media prefix/);
  });

  it("blocks a record that still points at an old account nobody maps", async () => {
    const data = seed();
    data.tables[config.sources.ledger.table]!.push({
      PK: "GROUP#main",
      SK: "WHEEL#all#late",
      kind: "WHEEL",
      winner: SUB.testLedger,
    });
    const { plan } = await planned(fakeAws(data));
    expect(plan.problems.join()).toMatch(/1 item\(s\) in ledger WHEEL# still reference an old account id/);
  });

  it("blocks collisions in the target table and bucket", async () => {
    const data = seed();
    data.tables[config.target.table]!.push({ PK: "GROUP#main", SK: "EXPENSE#expense-0001", kind: "EXPENSE" });
    data.buckets[config.target.mediaBucket]![`media/${SUB.broniaNew}/a1.jpg`] = "other";
    const { plan } = await planned(fakeAws(data));
    expect(plan.problems.join("\n")).toMatch(/key already taken in the target: ledger EXPENSE#/);
    expect(plan.problems.join("\n")).toMatch(/media key already taken/);
  });

  it("blocks when an account is missing in the new pool", async () => {
    const data = seed();
    data.pools[config.target.userPool] = data.pools[config.target.userPool]!.filter(user => user.username !== "bronia");
    const { plan } = await planned(fakeAws(data));
    expect(plan.toCreate).toEqual([{ login: "bronia", name: "Bronia" }]);
    expect(plan.problems.length).toBeGreaterThan(0);
  });
});

describe("apply", () => {
  it("copies into empty keys, records a manifest, verifies and leaves the sources untouched", async () => {
    const before = seed();
    const { fake, plan, manifest, result } = await applied();
    expect(result).toMatchObject({ ok: true, written: plan.writes.length, copied: 4 });
    expect(result.verification?.ok).toBe(true);
    expect(manifest).toHaveLength(plan.writes.length + plan.media.length);
    expect(
      fake.writes.every(write => write.where === config.target.table || write.where === config.target.mediaBucket),
    ).toBe(true);
    expect(fake.items(config.sources.ledger.table)).toEqual(before.tables[config.sources.ledger.table]);
    expect(fake.items(config.sources.journal.table)).toEqual(before.tables[config.sources.journal.table]);
    expect(fake.buckets.get(config.sources.ledger.mediaBucket)!.size).toBe(4);
    for (const item of fake.items(config.target.table)) expect([...referencedIds(item, oldSubs)]).toEqual([]);
    expect(fake.items(config.target.table).find(item => item.SK === `MEMBER#${SUB.lukaszNew}`)!.createdAt).toBe(
      "2026-12-20T00:00:00.000Z",
    );
    expect(
      fake.buckets.get(config.target.mediaBucket)!.get(`media/receipts/${SUB.broniaNew}/r1.jpg`)!.contentType,
    ).toBe("image/jpeg");
  });

  it("refuses a plan when the source changed after it", async () => {
    const { fake, plan } = await planned();
    fake.tables.get(config.sources.ledger.table)!.set("GROUP#main\u0000EXPENSE#late", {
      PK: "GROUP#main",
      SK: "EXPENSE#late",
      kind: "EXPENSE",
      payerId: SUB.broniaLedger,
    });
    const result = await apply({ io: fake.io, config, overrides, plan, record: quiet, log: quiet });
    expect(result).toMatchObject({ ok: false, written: 0 });
    expect(result.reason).toMatch(/changed since the plan/);
    expect(fake.writes).toEqual([]);
  });

  it("refuses a plan with problems", async () => {
    const data = seed();
    data.pools[config.target.userPool] = [];
    const { fake, plan } = await planned(fakeAws(data));
    const result = await apply({ io: fake.io, config, overrides, plan, record: quiet, log: quiet });
    expect(result.reason).toMatch(/problems/);
    expect(fake.writes).toEqual([]);
  });

  it("stops at a key taken during apply and never overwrites it", async () => {
    const { fake, plan } = await planned();
    const manifest: ManifestEntry[] = [];
    let count = 0;
    fake.beforePut.hook = (table, item) => {
      count += 1;
      if (count === 3)
        fake.tables.get(table)!.set(`${item.PK}\u0000${item.SK}`, { ...item, name: "someone else" } as Item);
    };
    const result = await apply({
      io: fake.io,
      config,
      overrides,
      plan,
      record: entry => manifest.push(entry),
      log: quiet,
    });
    expect(result).toMatchObject({ ok: false, written: 2 });
    expect(manifest).toHaveLength(2);
    const third = plan.writes[2]!;
    expect(fake.items(config.target.table).find(item => item.SK === third.SK)!.name).toBe("someone else");
  });
});

describe("guard", () => {
  it("throws on any write to a source table or bucket", async () => {
    const fake = fakeAws(seed());
    const io = guard(fake.io, {
      tables: [config.sources.ledger.table, config.sources.journal.table],
      buckets: [config.sources.ledger.mediaBucket],
    });
    await expect(io.putIfAbsent(config.sources.ledger.table, { PK: "x", SK: "y" })).rejects.toBeInstanceOf(
      ReadOnlyViolation,
    );
    await expect(io.deleteIfPresent(config.sources.journal.table, { PK: "x", SK: "y" })).rejects.toBeInstanceOf(
      ReadOnlyViolation,
    );
    await expect(io.deleteObject(config.sources.ledger.mediaBucket, "k")).rejects.toBeInstanceOf(ReadOnlyViolation);
    await expect(
      io.putObjectIfAbsent(config.sources.ledger.mediaBucket, "k", {
        body: new Uint8Array(),
        contentType: undefined,
        cacheControl: undefined,
      }),
    ).rejects.toBeInstanceOf(ReadOnlyViolation);
    expect(fake.writes).toEqual([]);
  });
});

describe("verify", () => {
  it("notices an item changed after the copy", async () => {
    const { fake, plan } = await applied();
    const key = `GROUP#main\u0000EXPENSE#expense-0001`;
    fake.tables
      .get(config.target.table)!
      .set(key, { ...fake.tables.get(config.target.table)!.get(key)!, amountCents: 1 });
    const result = await verify(fake.io, config, plan);
    expect(result).toMatchObject({ ok: false, changed: 1 });
  });
});

describe("undo", () => {
  it("dry run removes nothing", async () => {
    const { fake, manifest } = await applied();
    const writes = fake.writes.length;
    const result = await undo({ io: fake.io, config, entries: manifest, execute: false, includeModified: false });
    expect(result.items.remove).toBe(manifest.filter(entry => entry.type === "item").length);
    expect(fake.writes.length).toBe(writes);
  });

  it("removes only manifest entries from the target, keeps what was there and what changed since", async () => {
    const { fake, manifest } = await applied();
    const key = `GROUP#main\u0000EXPENSE#expense-0001`;
    fake.tables
      .get(config.target.table)!
      .set(key, { ...fake.tables.get(config.target.table)!.get(key)!, title: "Pizza i cola" });
    fake.tables
      .get(config.target.table)!
      .set("GROUP#main\u0000EXPENSE#new-after", { PK: "GROUP#main", SK: "EXPENSE#new-after", kind: "EXPENSE" });
    const result = await undo({ io: fake.io, config, entries: manifest, execute: true, includeModified: false });
    expect(result.items).toMatchObject({
      modified: 1,
      removed: manifest.filter(entry => entry.type === "item").length - 1,
    });
    expect(result.objects.removed).toBe(4);
    expect(
      fake
        .items(config.target.table)
        .map(item => item.SK)
        .sort(),
    ).toEqual([`EXPENSE#expense-0001`, "EXPENSE#new-after", `MEMBER#${SUB.lukaszNew}`].sort());
    expect(fake.buckets.get(config.sources.ledger.mediaBucket)!.size).toBe(4);
    expect(fake.items(config.sources.ledger.table)).toHaveLength(seed().tables[config.sources.ledger.table]!.length);
  });

  it("refuses a manifest that names a source table", async () => {
    const { fake, manifest } = await applied();
    const tampered: ManifestEntry[] = [
      ...manifest,
      {
        type: "item",
        table: config.sources.ledger.table,
        PK: "GROUP#main",
        SK: "EXPENSE#expense-0001",
        hash: "x",
        at: "",
      },
    ];
    const result = await undo({ io: fake.io, config, entries: tampered, execute: true, includeModified: true });
    expect(result.ok).toBe(false);
    expect(result.items.removed).toBe(0);
    expect(fake.items(config.target.table).length).toBeGreaterThan(1);
  });
});

describe("cli", () => {
  function workspace() {
    const root = mkdtempSync(join(tmpdir(), "orbit-migration-"));
    writeFileSync(join(root, "migration.config.local.json"), JSON.stringify(config));
    writeFileSync(join(root, "migration.accounts.local.json"), JSON.stringify(overrides));
    return root;
  }

  it("runs plan, apply, verify and undo end to end without printing record contents", async () => {
    const root = workspace();
    const fake = fakeAws(seed());
    const lines: string[] = [];
    const context = {
      root,
      makeIo: () => fake.io,
      log: (line: string) => lines.push(line),
      now: () => new Date("2026-12-21T12:00:00.000Z"),
    };

    expect(await main(["plan", "--out", "plan.json"], context)).toBe(0);
    expect(fake.writes).toEqual([]);
    expect(await main(["apply", "--plan", "plan.json"], context)).toBe(2);
    expect(await main(["apply", "--plan", "plan.json", "--confirm", config.sources.ledger.table], context)).toBe(2);
    expect(fake.writes).toEqual([]);
    expect(await main(["apply", "--plan", "plan.json", "--confirm", config.target.table], context)).toBe(0);
    expect(lines).toContain("APPLY OK");
    const runs = readdirSync(join(root, "migration-runs"));
    expect(runs).toHaveLength(1);
    expect(
      readFileSync(join(root, "migration-runs", runs[0]!, "manifest.jsonl"), "utf8")
        .trim()
        .split("\n"),
    ).toHaveLength(13 + 6 + 4);

    expect(await main(["verify"], context)).toBe(0);
    expect(await main(["undo", "--out", "undo.json"], context)).toBe(0);
    expect(fake.items(config.target.table).length).toBeGreaterThan(1);
    expect(await main(["undo", "--plan", "undo.json", "--confirm", config.target.table], context)).toBe(0);
    expect(fake.items(config.target.table)).toHaveLength(1);

    const output = lines.join("\n") + readFileSync(join(root, "plan.json"), "utf8");
    for (const secret of [...PRIVATE, "Pizza", "serio?", "Domek", "nie jadłem", "Mazury"])
      expect(output).not.toContain(secret);
  });

  it("simulates missing accounts for a dry run and refuses to apply that plan", async () => {
    const root = workspace();
    writeFileSync(join(root, "migration.accounts.local.json"), JSON.stringify({ ledger: {}, journal: {} }));
    const data = seed();
    data.pools[config.target.userPool] = [];
    const fake = fakeAws(data);
    const lines: string[] = [];
    const context = { root, makeIo: () => fake.io, log: (line: string) => lines.push(line) };
    expect(await main(["plan", "--assume-accounts", "--out", "sim.json"], context)).toBe(3);
    expect(lines.join("\n")).toMatch(/SIMULATED/);
    expect(lines.join("\n")).toMatch(/ready: fingerprint/);
    expect(await main(["apply", "--plan", "sim.json", "--confirm", config.target.table], context)).toBe(1);
    expect(lines.join("\n")).toMatch(/cannot be applied/);
    expect(fake.writes).toEqual([]);
    expect(existsSync(join(root, "migration-runs"))).toBe(false);
  });

  it("reads the local config, falls back to the old file name and explains a missing one", async () => {
    const root = mkdtempSync(join(tmpdir(), "orbit-migration-"));
    const lines: string[] = [];
    const context = { root, makeIo: () => fakeAws(seed()).io, log: (line: string) => lines.push(line) };
    expect(await main(["accounts"], context)).toBe(2);
    expect(lines.join("\n")).toMatch(/copy migration\.config\.example\.json to migration\.config\.local\.json/);
    expect(() => configPath(root, {})).toThrow(/no migration config/);

    writeFileSync(join(root, "migration.config.json"), JSON.stringify(config));
    expect(configPath(root, {})).toBe(join(root, "migration.config.json"));
    writeFileSync(join(root, "migration.config.local.json"), JSON.stringify(config));
    expect(configPath(root, {})).toBe(join(root, "migration.config.local.json"));
    expect(configPath(root, { config: "other.json" })).toBe(join(root, "other.json"));
  });

  it("ships an example config that passes the schema and holds no real identifiers", () => {
    const example = readFileSync(new URL("../../migration.config.example.json", import.meta.url), "utf8");
    expect(configSchema.safeParse(JSON.parse(example)).success).toBe(true);
    expect(example).not.toMatch(/\d{12}/);
    expect(example).not.toMatch(/eu-central-1_[A-Za-z0-9]{9}"/);
  });

  it("lists the accounts to create", async () => {
    const root = workspace();
    const data = seed();
    data.pools[config.target.userPool] = [];
    const lines: string[] = [];
    expect(await main(["accounts"], { root, makeIo: () => fakeAws(data).io, log: line => lines.push(line) })).toBe(1);
    expect(lines).toContain('  npm run add-user -- bronia "Bronia" --journal-only');
    expect(lines).toContain('  npm run add-user -- lukasz "Łukasz" --journal-only');
  });
});
