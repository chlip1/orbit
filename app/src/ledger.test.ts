import { describe, expect, it } from "vitest";
import { balances, counted, debtorRanking, memberStats, pairTransfers, settle } from "./ledger";
import type { Expense, Member, Payment, Snapshot } from "./model";
import { parseMoney, splitEqually } from "./money";

const member = (id: string): Member => ({ id, name: id, photoKey: null, createdAt: `2026-01-01T00:00:0${id.length}Z` });

const expense = (id: string, payerId: string, amountCents: number, date: string, shareIds: string[]): Expense => ({
  id,
  title: id,
  amountCents,
  payerId,
  date,
  category: "food",
  splitMode: "equal",
  shares: splitEqually(amountCents, shareIds),
  receiptKey: null,
  disputes: [],
  basketId: null,
  createdBy: payerId,
  createdAt: `${date}T12:00:00Z`,
  updatedAt: null,
  updatedBy: null,
});

const payment = (fromId: string, toId: string, amountCents: number, date: string): Payment => ({
  id: `${fromId}-${toId}-${date}`,
  fromId,
  toId,
  amountCents,
  date,
  proofKey: null,
  basketId: null,
  status: "confirmed",
  confirmedAt: `${date}T18:00:00Z`,
  createdBy: fromId,
  createdAt: `${date}T18:00:00Z`,
});

const snapshot: Snapshot = {
  members: ["bronia", "mietek", "jarema"].map(member),
  expenses: [
    expense("pizza", "bronia", 9000, "2026-12-01", ["bronia", "mietek", "jarema"]),
    expense("taxi", "mietek", 3000, "2026-12-03", ["mietek", "jarema"]),
  ],
  payments: [payment("mietek", "bronia", 1500, "2026-12-05")],
  log: [],
  baskets: [],
  comments: [],
};

describe("money", () => {
  it("splits with the remainder spread over the first people", () => {
    expect(splitEqually(1000, ["a", "b", "c"]).map(share => share.amountCents)).toEqual([334, 333, 333]);
  });

  it("parses Polish decimal input", () => {
    expect(parseMoney("12,50")).toBe(1250);
    expect(parseMoney("1 200")).toBe(120000);
    expect(parseMoney("12,555")).toBeNull();
  });
});

describe("ledger", () => {
  it("computes balances that sum to zero", () => {
    const result = balances(snapshot);
    expect(result.get("bronia")).toBe(4500);
    expect(result.get("mietek")).toBe(0);
    expect(result.get("jarema")).toBe(-4500);
    expect([...result.values()].reduce((a, b) => a + b, 0)).toBe(0);
  });

  it("settles with the fewest obvious transfers", () => {
    expect(settle(balances(snapshot))).toEqual([{ fromId: "jarema", toId: "bronia", amountCents: 4500, basketId: null }]);
  });

  it("tracks how long someone has been in debt and how fast they repay", () => {
    // Mietek musi oddać Broni całe 30 zł: to, że Jarema wisi jemu, nie kasuje jego długu u Broni.
    const repaid = { ...snapshot, payments: [...snapshot.payments, payment("mietek", "bronia", 1500, "2026-12-07")] };
    const stats = memberStats(repaid, "2026-12-13");
    const jarema = stats.get("jarema")!;
    expect(jarema.debtSince).toBe("2026-12-01");
    expect(jarema.daysInDebt).toBe(12);
    expect(jarema.maxDebtCents).toBe(4500);
    expect(jarema.owesCents).toBe(4500);
    const mietek = stats.get("mietek")!;
    expect(memberStats(snapshot, "2026-12-13").get("mietek")!.owesCents).toBe(1500);
    expect(mietek.owesCents).toBe(0);
    expect(mietek.repaidEpisodes).toBe(1);
    expect(mietek.avgDaysToRepay).toBe(6);
    expect(debtorRanking(stats)[0]!.memberId).toBe("jarema");
  });
});

describe("counted", () => {
  it("ignores disputed expenses and payments still waiting for the recipient", () => {
    const disputed = { ...expense("fake", "bronia", 60000, "2026-12-06", ["bronia", "jarema"]), disputes: [{ memberId: "jarema", reason: "nie było mnie", at: "x" }] };
    const pending = { ...payment("jarema", "bronia", 2500, "2026-12-07"), status: "pending" as const, confirmedAt: null };
    const withNoise: Snapshot = { ...snapshot, expenses: [...snapshot.expenses, disputed], payments: [...snapshot.payments, pending] };
    expect(balances(counted(withNoise))).toEqual(balances(snapshot));
  });
});

describe("pairTransfers", () => {
  it("never moves a debt onto a third person", () => {
    const chain: Snapshot = {
      members: ["babel", "lukasz", "mietas"].map(member),
      expenses: [
        { ...expense("pizza", "lukasz", 10000, "2026-12-01", ["babel"]) },
        { ...expense("piwo", "mietas", 5000, "2026-12-02", ["lukasz"]) },
      ],
      payments: [],
      log: [],
      baskets: [],
      comments: [],
    };
    expect(pairTransfers(chain)).toEqual([
      { fromId: "babel", toId: "lukasz", amountCents: 10000, basketId: null },
      { fromId: "lukasz", toId: "mietas", amountCents: 5000, basketId: null },
    ]);
    // stara metoda przerzuciłaby połowę długu Bąbel na Mietasa
    expect(settle(balances(chain))).toContainEqual({ fromId: "babel", toId: "mietas", amountCents: 5000, basketId: null });
  });

  it("nets debts only within a pair and applies payments to that pair", () => {
    const pair: Snapshot = {
      members: ["bronia", "mietek"].map(member),
      expenses: [expense("a", "mietek", 5000, "2026-12-01", ["bronia"]), expense("b", "bronia", 2000, "2026-12-02", ["mietek"])],
      payments: [payment("bronia", "mietek", 1000, "2026-12-03")],
      log: [],
      baskets: [],
      comments: [],
    };
    expect(pairTransfers(pair)).toEqual([{ fromId: "bronia", toId: "mietek", amountCents: 2000, basketId: null }]);
    const stats = memberStats(pair, "2026-12-10");
    expect(stats.get("bronia")!.owesCents).toBe(2000);
    expect(stats.get("mietek")!.owedCents).toBe(2000);
  });
});

describe("groups", () => {
  it("keeps debts and payments inside their group", () => {
    const groups: Snapshot = {
      members: ["bronia", "mietek"].map(member),
      expenses: [
        { ...expense("wypad", "mietek", 6000, "2026-12-01", ["bronia"]), basketId: "trip" },
        expense("ogolne", "bronia", 1000, "2026-12-02", ["mietek"]),
      ],
      payments: [{ ...payment("bronia", "mietek", 2000, "2026-12-03"), basketId: "trip" }],
      log: [],
      baskets: [],
      comments: [],
    };
    expect(pairTransfers(groups)).toEqual([
      { fromId: "bronia", toId: "mietek", amountCents: 4000, basketId: "trip" },
      { fromId: "mietek", toId: "bronia", amountCents: 1000, basketId: null },
    ]);
    const stats = memberStats(groups, "2026-12-10");
    expect(stats.get("bronia")!.owesCents).toBe(4000);
    expect(stats.get("bronia")!.owedCents).toBe(1000);
  });
});
