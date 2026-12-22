import { describe, expect, it } from "vitest";
import { apply } from "./apply.js";
import { JOURNAL_KINDS, kindOf } from "./catalog.js";
import { config, fakeAws, journalSeed, overrides, PRIVATE, seed, SUB } from "./fake.js";
import type { Item } from "./io.js";
import { buildPlan, collect } from "./plan.js";

const contains = (item: Item, text: string) =>
  JSON.stringify(item, (_key, value) => (value instanceof Set ? [...value] : value)).includes(text);

async function migrateWith(data = seed(), with_ = overrides) {
  const fake = fakeAws(data);
  const { plan } = buildPlan(await collect(fake.io, config, with_), config, with_);
  const result = await apply({ io: fake.io, config, overrides: with_, plan, record: () => {}, log: () => {} });
  return { fake, plan, result, target: fake.items(config.target.table) };
}

describe("journal isolation", () => {
  it("puts every journal item under its owner's new partition and nowhere else", async () => {
    const { result, target } = await migrateWith();
    expect(result.ok).toBe(true);
    const journal = target.filter(item => item.PK.startsWith("U#"));
    expect(journal).toHaveLength(journalSeed().length);
    expect(
      journal
        .filter(item => item.PK === `U#${SUB.lukaszNew}`)
        .map(item => item.SK)
        .sort(),
    ).toEqual(
      journalSeed()
        .filter(item => item.PK === `U#${SUB.lukaszJournal}`)
        .map(item => item.SK)
        .sort(),
    );
    expect(journal.filter(item => item.PK === `U#${SUB.broniaNew}`).map(item => item.SK)).toEqual(["TODO#todo-2"]);
    expect(journal.find(item => item.SK === "TODO#todo-2")!.owner).toBe(SUB.broniaNew);
  });

  it("never writes a journal item or its text into the crew partition", async () => {
    const { target } = await migrateWith();
    const crew = target.filter(item => item.PK === "GROUP#main");
    for (const item of crew) {
      for (const secret of PRIVATE) expect(contains(item, secret)).toBe(false);
      expect(item.kind).toBe(kindOf(item.SK));
    }
    expect(crew.filter(item => item.SK.startsWith("LOG#")).every(item => item.kind === "LOG")).toBe(true);
    expect(crew.some(item => JOURNAL_KINDS.includes(kindOf(item.SK)) && item.kind !== "LOG")).toBe(false);
  });

  it("keeps one person's journal out of another person's partition", async () => {
    const { target } = await migrateWith();
    const lukasz = target.filter(item => item.PK === `U#${SUB.lukaszNew}`);
    expect(lukasz.some(item => contains(item, PRIVATE[2]!))).toBe(false);
    const bronia = target.filter(item => item.PK === `U#${SUB.broniaNew}`);
    expect(bronia.some(item => contains(item, PRIVATE[0]!) || contains(item, PRIVATE[1]!))).toBe(false);
  });

  it("writes nothing for a journal left out with null", async () => {
    const { target, plan } = await migrateWith(seed(), { ledger: {}, journal: { "bronia@example.com": null } });
    expect(plan.problems).toEqual([]);
    expect(target.some(item => contains(item, PRIVATE[2]!))).toBe(false);
    expect(target.some(item => item.PK === `U#${SUB.broniaNew}`)).toBe(false);
  });

  it("does not move journal partitions found in the ledger table into the crew", async () => {
    const data = seed();
    data.tables[config.sources.ledger.table]!.push({
      PK: `U#${SUB.lukaszLedger}`,
      SK: "NOTE#x#y",
      text: "zgubiona notatka",
    });
    const { result, target, fake } = await migrateWith(data);
    expect(result.ok).toBe(false);
    expect(fake.writes).toEqual([]);
    expect(target.some(item => contains(item, "zgubiona notatka"))).toBe(false);
  });

  it("does not migrate a journal whose owner is unknown in the old pool", async () => {
    const data = seed();
    data.tables[config.sources.journal.table]!.push({
      PK: "U#99999999-9999-4999-8999-999999999999",
      SK: "TODO#z",
      text: "obcy",
    });
    const { plan, result, target } = await migrateWith(data);
    expect(plan.problems.join()).toMatch(/missing from the old pool/);
    expect(result.ok).toBe(false);
    expect(target.some(item => contains(item, "obcy"))).toBe(false);
  });
});
