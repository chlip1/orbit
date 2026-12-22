import { describe, expect, it } from "vitest";
import { visibleTo } from "../../backend/src/model";
import { attentionCount, attentionIn, CREW, groupSummaries, isMemberOf, leadGroup, managedOnly, nextMove, quickGroup, scopeSnapshot, standingIn } from "./groups";
import { counted, memberStats, pairTransfers } from "./ledger";
import type { Basket, Comment, Expense, Member, Payment, Snapshot } from "./model";
import { splitEqually } from "./money";

const member = (id: string): Member => ({ id, name: id, photoKey: null, createdAt: "2026-01-01T00:00:00Z" });

const basket = (id: string, memberIds: string[]): Basket => ({ id, name: `grupa ${id}`, memberIds, createdBy: memberIds[0]!, createdAt: "2026-01-01T00:00:00Z" });

const expense = (id: string, payerId: string, amountCents: number, basketId: string | null, shareIds: string[], createdAt = "2026-12-01T10:00:00Z"): Expense => ({
  id,
  title: `wydatek ${id}`,
  amountCents,
  payerId,
  date: createdAt.slice(0, 10),
  category: "food",
  splitMode: "equal",
  shares: splitEqually(amountCents, shareIds),
  receiptKey: `media/receipts/${payerId}/${id}.jpg`,
  disputes: [],
  basketId,
  createdBy: payerId,
  createdAt,
  updatedAt: null,
  updatedBy: null,
});

const payment = (id: string, fromId: string, toId: string, amountCents: number, basketId: string | null, status: Payment["status"] = "confirmed"): Payment => ({
  id,
  fromId,
  toId,
  amountCents,
  date: "2026-12-02",
  proofKey: null,
  basketId,
  status,
  confirmedAt: status === "confirmed" ? "2026-12-02T10:00:00Z" : null,
  createdBy: fromId,
  createdAt: "2026-12-02T10:00:00Z",
});

const comment = (id: string, subjectId: string, basketId: string | null, authorId: string): Comment => ({ id, subjectKind: "expense", subjectId, basketId, authorId, text: "hej", at: "2026-12-03T10:00:00Z" });

/** Bronia i Mietek są na nartach; Bronia i Cezary mają wspólne mieszkanie; Mietek, Cezary i Daria mają tajną grupę. */
const full: Snapshot = {
  members: ["bronia", "mietek", "cezary", "daria"].map(member),
  baskets: [basket("narty", ["bronia", "mietek"]), basket("mieszkanie", ["bronia", "cezary"]), basket("tajna", ["mietek", "cezary", "daria"])],
  expenses: [
    expense("e1", "bronia", 10000, "narty", ["bronia", "mietek"]),
    expense("e2", "cezary", 30000, "mieszkanie", ["bronia", "cezary"]),
    expense("e3", "daria", 90000, "tajna", ["mietek", "cezary", "daria"]),
    expense("e4", "mietek", 4000, null, ["bronia", "mietek", "cezary", "daria"]),
  ],
  payments: [payment("p1", "mietek", "bronia", 2000, "narty"), payment("p2", "bronia", "cezary", 5000, "mieszkanie", "pending")],
  log: [
    { id: "l1", at: "2026-12-01T10:00:00Z", basketId: "narty", actorId: "bronia", action: "expense.create", subjectId: "e1" },
    { id: "l2", at: "2026-12-01T10:00:00Z", basketId: "tajna", actorId: "daria", action: "expense.create", subjectId: "e3" },
  ],
  comments: [comment("c1", "e2", "mieszkanie", "cezary"), comment("c2", "e3", "tajna", "cezary")],
};

const seen = () => "";

describe("what the server sends and the client shows", () => {
  it("never gives Bronia anything from a group she is not in", () => {
    const visible = visibleTo(full, "bronia");
    expect(visible.baskets.map(item => item.id).sort()).toEqual(["mieszkanie", "narty"]);
    expect(visible.expenses.map(item => item.id).sort()).toEqual(["e1", "e2", "e4"]);
    expect(visible.comments.map(item => item.id)).toEqual(["c1"]);
    expect(visible.log.map(item => item.id)).toEqual(["l1"]);
    const summaries = groupSummaries(visible, "bronia", {}, seen);
    expect(summaries.map(item => item.id).sort()).toEqual([CREW, "mieszkanie", "narty"]);
    expect(JSON.stringify(summaries)).not.toContain("tajna");
  });

  it("keeps a group closed even for the admin who manages it but is not a member", () => {
    const visible = visibleTo(full, "bronia", true);
    expect(visible.baskets.map(item => item.id)).toContain("tajna");
    expect(visible.expenses.some(item => item.basketId === "tajna")).toBe(false);
    expect(scopeSnapshot(visible, "tajna", "bronia")).toBeNull();
    expect(groupSummaries(visible, "bronia", {}, seen).map(item => item.id)).not.toContain("tajna");
    expect(managedOnly(visible, "bronia", true).map(item => item.id)).toEqual(["tajna"]);
    expect(managedOnly(visible, "bronia", false)).toEqual([]);
  });

  it("refuses to scope into a group the person is not in, even with full data on the client", () => {
    expect(scopeSnapshot(full, "tajna", "bronia")).toBeNull();
    expect(scopeSnapshot(full, "nie-ma", "bronia")).toBeNull();
    expect(scopeSnapshot(full, CREW, "obcy")).toBeNull();
    expect(isMemberOf(full, CREW, "bronia")).toBe(true);
    expect(isMemberOf(full, "mieszkanie", "mietek")).toBe(false);
  });

  it("scopes a group to its own members, expenses, payments, comments and log", () => {
    const scoped = scopeSnapshot(full, "mieszkanie", "bronia")!;
    expect(scoped.members.map(item => item.id).sort()).toEqual(["bronia", "cezary"]);
    expect(scoped.expenses.map(item => item.id)).toEqual(["e2"]);
    expect(scoped.payments.map(item => item.id)).toEqual(["p2"]);
    expect(scoped.comments.map(item => item.id)).toEqual(["c1"]);
    expect(scoped.baskets.map(item => item.id)).toEqual(["mieszkanie"]);
    const crew = scopeSnapshot(full, CREW, "bronia")!;
    expect(crew.expenses.map(item => item.id)).toEqual(["e4"]);
    expect(crew.members).toHaveLength(4);
  });
});

describe("balance per group", () => {
  const transfers = pairTransfers(counted(full));

  it("never mixes debts between groups", () => {
    expect(standingIn(transfers, "narty", "bronia")).toBe(5000 - 2000);
    expect(standingIn(transfers, "mieszkanie", "bronia")).toBe(-15000);
    expect(standingIn(transfers, null, "bronia")).toBe(-1000);
    expect(standingIn(transfers, "tajna", "bronia")).toBe(0);
  });

  it("gives the same number in the group list and inside the group", () => {
    const visible = visibleTo(full, "bronia");
    const summaries = groupSummaries(visible, "bronia", {}, seen);
    for (const summary of summaries) {
      const scoped = scopeSnapshot(visible, summary.id, "bronia")!;
      expect(memberStats(counted(scoped)).get("bronia")!.balanceCents).toBe(summary.standingCents);
    }
  });

  it("ignores pending payments and disputed expenses until they count", () => {
    const disputed = { ...full, expenses: full.expenses.map(item => (item.id === "e2" ? { ...item, disputes: [{ memberId: "bronia", reason: "nie moje", at: "2026-12-03T00:00:00Z" }] } : item)) };
    expect(standingIn(pairTransfers(counted(disputed)), "mieszkanie", "bronia")).toBe(0);
  });

  it("counts what waits for me and what is new since my last visit, per group", () => {
    const visible = visibleTo(full, "cezary");
    const flat = scopeSnapshot(visible, "mieszkanie", "cezary")!;
    expect(attentionIn(flat, "cezary", seen)).toEqual({ toConfirm: 1, rejected: 0, disputed: 0, restore: 0, unread: 0 });
    const bronia = scopeSnapshot(visibleTo(full, "bronia"), "mieszkanie", "bronia")!;
    expect(attentionCount(attentionIn(bronia, "bronia", seen))).toBe(1);
    expect(attentionCount(attentionIn(bronia, "bronia", () => "2026-12-04T00:00:00Z"))).toBe(0);
    const before = groupSummaries(visibleTo(full, "mietek"), "mietek", { narty: "2026-11-30T00:00:00Z" }, seen).find(item => item.id === "narty")!;
    const after = groupSummaries(visibleTo(full, "mietek"), "mietek", { narty: "2026-12-05T00:00:00Z" }, seen).find(item => item.id === "narty")!;
    expect(before.fresh).toBe(1);
    expect(after.fresh).toBe(0);
  });

  it("shows the whole-crew group only when something lives outside groups", () => {
    const noGeneral = { ...full, expenses: full.expenses.filter(item => item.basketId) };
    expect(groupSummaries(noGeneral, "bronia", {}, seen).map(item => item.id)).not.toContain(CREW);
  });

  it("gives an account without a crew profile no groups at all", () => {
    expect(groupSummaries(full, "dziennik-only", {}, seen)).toEqual([]);
  });
});

describe("the last group as a shortcut", () => {
  const bronia = groupSummaries(visibleTo(full, "bronia"), "bronia", {}, seen);

  it("adds straight to the last opened group while I am still in it", () => {
    expect(quickGroup(bronia, "mieszkanie")?.id).toBe("mieszkanie");
    expect(quickGroup(bronia, CREW)?.id).toBe(CREW);
  });

  it("never jumps into a group I am not in, even if it was remembered on this phone", () => {
    expect(quickGroup(bronia, "tajna")).toBeNull();
    expect(quickGroup(bronia, "nie-ma")).toBeNull();
    expect(leadGroup(bronia, "tajna")?.id).not.toBe("tajna");
  });

  it("asks which group when nothing is remembered and there is more than one", () => {
    expect(quickGroup(bronia, null)).toBeNull();
    const single = bronia.filter(group => group.id === "narty");
    expect(quickGroup(single, null)?.id).toBe("narty");
    expect(leadGroup(bronia, null)?.id).toBe(bronia[0]!.id);
    expect(leadGroup([], "narty")).toBeNull();
  });

  it("keeps only my own transfers in each group, my debts first", () => {
    for (const group of bronia) for (const transfer of group.mine) expect([transfer.fromId, transfer.toId]).toContain("bronia");
    const narty = bronia.find(group => group.id === "narty")!;
    expect(narty.mine).toEqual([{ fromId: "mietek", toId: "bronia", amountCents: 3000, basketId: "narty" }]);
    expect(nextMove(narty, "bronia")).toEqual({ transfer: narty.mine[0], pay: false });
  });

  it("offers no settle shortcut while a payment for that pair waits for confirmation", () => {
    const flat = bronia.find(group => group.id === "mieszkanie")!;
    expect(flat.mine[0]).toMatchObject({ fromId: "bronia", toId: "cezary" });
    expect(nextMove(flat, "bronia")).toBeNull();
    const settled = groupSummaries(visibleTo({ ...full, payments: full.payments.filter(item => item.id !== "p2") }, "bronia"), "bronia", {}, seen).find(group => group.id === "mieszkanie")!;
    expect(nextMove(settled, "bronia")).toMatchObject({ pay: true, transfer: { toId: "cezary", amountCents: 15000 } });
  });
});
