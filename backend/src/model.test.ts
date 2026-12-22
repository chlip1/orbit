import { describe, expect, it } from "vitest";
import {
  expenseProblem,
  normalizePayment,
  paymentRemoval,
  receiptKey,
  visibleTo,
  type Basket,
  type Expense,
  type LogEntry,
  type Payment,
} from "./model.js";

describe("expenseProblem", () => {
  const ids = new Set(["aaaaaaaa", "bbbbbbbb"]);
  const base = {
    title: "Pizza",
    amountCents: 1000,
    payerId: "aaaaaaaa",
    date: "2026-12-13",
    category: "food" as const,
    splitMode: "exact" as const,
    receiptKey: "media/receipts/aaaaaaaa/1234abcd.jpg",
  };

  it("requires shares to add up to the amount", () => {
    expect(
      expenseProblem(
        {
          ...base,
          shares: [
            { memberId: "aaaaaaaa", amountCents: 500 },
            { memberId: "bbbbbbbb", amountCents: 500 },
          ],
        },
        ids,
      ),
    ).toBeNull();
    expect(expenseProblem({ ...base, shares: [{ memberId: "aaaaaaaa", amountCents: 400 }] }, ids)).toBe(
      "shares_do_not_add_up",
    );
    expect(expenseProblem({ ...base, shares: [{ memberId: "cccccccc", amountCents: 1000 }] }, ids)).toBe(
      "unknown_member",
    );
  });
});

describe("receiptKey", () => {
  it("accepts only receipts under the receipts prefix", () => {
    expect(receiptKey.safeParse("media/receipts/aaaaaaaa/1234abcd-ef.jpg").success).toBe(true);
    expect(receiptKey.safeParse("media/aaaaaaaa/1234abcd.jpg").success).toBe(false);
    expect(receiptKey.safeParse("media/receipts/../x.jpg").success).toBe(false);
  });
});

describe("paymentRemoval", () => {
  const payment = (status: Payment["status"]): Payment => ({
    id: "p1",
    fromId: "debtor00",
    toId: "lender00",
    amountCents: 5000,
    date: "2026-12-14",
    proofKey: null,
    basketId: null,
    status,
    confirmedAt: status === "confirmed" ? "2026-12-14T10:00:00Z" : null,
    createdBy: "debtor00",
    createdAt: "2026-12-14T09:00:00Z",
  });

  it("lets the recipient reject and the debtor cancel a pending payment", () => {
    expect(paymentRemoval(payment("pending"), "lender00")).toBe("payment.reject");
    expect(paymentRemoval(payment("pending"), "debtor00")).toBe("payment.cancel");
    expect(paymentRemoval(payment("pending"), "someone0")).toBeNull();
  });

  it("keeps a rejected payment: only the debtor can withdraw it", () => {
    expect(paymentRemoval(payment("rejected"), "lender00")).toBeNull();
    expect(paymentRemoval(payment("rejected"), "debtor00")).toBe("payment.cancel");
  });

  it("never lets the recipient erase a confirmed payment", () => {
    expect(paymentRemoval(payment("confirmed"), "lender00")).toBeNull();
    expect(paymentRemoval(payment("confirmed"), "debtor00")).toBe("payment.withdraw");
  });

  it("treats legacy payments as confirmed", () => {
    const { status: _status, confirmedAt: _at, proofKey: _proof, ...legacy } = payment("pending");
    expect(normalizePayment(legacy as Payment).status).toBe("confirmed");
  });
});

describe("visibleTo", () => {
  const trip: Basket = {
    id: "trip0000",
    name: "Wypad",
    memberIds: ["lukasz00", "mietek00"],
    createdBy: "lukasz00",
    createdAt: "x",
  };
  const expense = (id: string, basketId: string | null) => ({ id, basketId }) as Expense;
  const payment = (id: string, basketId: string | null) => ({ id, basketId }) as Payment;
  const entry = (id: string, basketId: string | null, actorId = "lukasz00") => ({ id, basketId, actorId }) as LogEntry;
  const snapshot = {
    baskets: [trip],
    expenses: [expense("e-all", null), expense("e-trip", "trip0000")],
    payments: [payment("p-all", null), payment("p-trip", "trip0000")],
    log: [entry("l-all", null), entry("l-trip", "trip0000"), entry("l-gone", "gone0000", "lukasz00")],
  };

  it("hides a private group from people outside it", () => {
    const seen = visibleTo(snapshot, "bartas00");
    expect(seen.baskets).toEqual([]);
    expect(seen.expenses.map(item => item.id)).toEqual(["e-all"]);
    expect(seen.payments.map(item => item.id)).toEqual(["p-all"]);
    expect(seen.log.map(item => item.id)).toEqual(["l-all"]);
  });

  it("shows the group to its members", () => {
    const seen = visibleTo(snapshot, "mietek00");
    expect(seen.baskets.map(item => item.id)).toEqual(["trip0000"]);
    expect(seen.expenses.map(item => item.id)).toEqual(["e-all", "e-trip"]);
    expect(seen.log.map(item => item.id)).toEqual(["l-all", "l-trip"]);
    expect(visibleTo(snapshot, "lukasz00").log.map(item => item.id)).toContain("l-gone");
  });
});

describe("roulette payout", async () => {
  const { payout, RED } = await import("./casino.js");
  it("pays European odds and loses outside bets on zero", () => {
    expect(payout({ type: "straight", value: 17, amount: 10 }, 17)).toBe(360);
    expect(payout({ type: "straight", value: 17, amount: 10 }, 18)).toBe(0);
    expect(payout({ type: "red", amount: 10 }, 1)).toBe(20);
    expect(payout({ type: "black", amount: 10 }, 2)).toBe(20);
    expect(payout({ type: "red", amount: 10 }, 0)).toBe(0);
    expect(payout({ type: "even", amount: 10 }, 0)).toBe(0);
    expect(payout({ type: "low", amount: 10 }, 18)).toBe(20);
    expect(payout({ type: "high", amount: 10 }, 19)).toBe(20);
    expect(payout({ type: "dozen", value: 3, amount: 10 }, 36)).toBe(30);
    expect(payout({ type: "column", value: 1, amount: 10 }, 34)).toBe(30);
    expect(payout({ type: "column", value: 3, amount: 10 }, 36)).toBe(30);
    expect(RED.size).toBe(18);
  });

  it("supports every inside bet with the right odds", async () => {
    const { betProblem } = await import("./casino.js");
    const bet = (numbers: number[], amount = 10) => ({ type: "numbers" as const, numbers, amount });
    expect(payout(bet([17, 20]), 20)).toBe(180); // split 17:1
    expect(payout(bet([13, 14, 15]), 14)).toBe(120); // ulica 11:1
    expect(payout(bet([17, 18, 20, 21]), 21)).toBe(90); // narożnik 8:1
    expect(payout(bet([31, 32, 33, 34, 35, 36]), 36)).toBe(60); // six line 5:1
    expect(payout(bet([0, 1, 2, 3]), 0)).toBe(90); // pierwsza czwórka 8:1
    expect(payout(bet([0, 2, 3]), 2)).toBe(120); // trio 11:1
    expect(payout(bet([17, 20]), 19)).toBe(0);
    for (const ok of [
      [17, 20],
      [3, 2],
      [0, 3],
      [1, 2, 3],
      [0, 1, 2, 3],
      [5, 6, 8, 9],
      [4, 5, 6, 7, 8, 9],
    ])
      expect(betProblem(bet(ok))).toBeNull();
    for (const bad of [
      [3, 4],
      [17, 21],
      [1, 5],
      [3, 4, 6, 7],
      [2, 3, 4],
      [1, 2, 3, 7, 8, 9],
      [17, 17],
    ])
      expect(betProblem(bet(bad))).toBe("invalid_bet");
  });
});

describe("race", async () => {
  const { simulateRace, RACE_FINISH } = await import("./casino.js");
  it("always finishes with exactly one winner at the line, lasts long and is not rigged", () => {
    const runners = ["aaaaaaaa", "bbbbbbbb", "cccccccc"];
    const wins = new Map<string, number>();
    for (let round = 0; round < 3000; round++) {
      const { winner, ticks } = simulateRace(runners);
      const last = ticks[ticks.length - 1]!;
      expect(last.filter(value => value === RACE_FINISH)).toHaveLength(1);
      expect(last[runners.indexOf(winner)]).toBe(RACE_FINISH);
      expect(ticks.length).toBeGreaterThan(35);
      wins.set(winner, (wins.get(winner) ?? 0) + 1);
    }
    for (const runner of runners) expect(wins.get(runner)!).toBeGreaterThan(850);
  });
});

describe("race payouts", async () => {
  const { racePayout, simulateRace } = await import("./casino.js");
  it("pays fair odds for winner and podium bets", () => {
    const order = ["a0000000", "b0000000", "c0000000", "d0000000", "e0000000", "f0000000"];
    expect(racePayout("win", "a0000000", 100, order)).toBe(600);
    expect(racePayout("win", "b0000000", 100, order)).toBe(0);
    expect(racePayout("podium", "c0000000", 100, order)).toBe(200);
    expect(racePayout("podium", "d0000000", 100, order)).toBe(0);
  });
  it("returns a full finishing order headed by the winner", () => {
    const runners = ["a0000000", "b0000000", "c0000000", "d0000000"];
    for (let round = 0; round < 200; round++) {
      const { winner, order } = simulateRace(runners);
      expect(order[0]).toBe(winner);
      expect([...order].sort()).toEqual([...runners].sort());
    }
  });
});

describe("rocket", async () => {
  const { drawCrash, multiplierAt, crashTimeMs } = await import("./games.js");
  const { createHash } = await import("node:crypto");
  it("crashes fairly: about half the rounds reach ×2, a tenth reach ×10", () => {
    let two = 0;
    let ten = 0;
    const rounds = 40_000;
    for (let index = 0; index < rounds; index++) {
      const { crash } = drawCrash();
      expect(crash).toBeGreaterThanOrEqual(1);
      if (crash >= 2) two++;
      if (crash >= 10) ten++;
    }
    expect(two / rounds).toBeGreaterThan(0.47);
    expect(two / rounds).toBeLessThan(0.53);
    expect(ten / rounds).toBeGreaterThan(0.085);
    expect(ten / rounds).toBeLessThan(0.115);
  });
  it("commits to the crash point with a hash that the seed reveals", () => {
    const { crash, seed, hash } = drawCrash();
    expect(
      createHash("sha256")
        .update(`${seed}:${crash.toFixed(2)}`)
        .digest("hex"),
    ).toBe(hash);
  });
  it("grows the multiplier over time and crashes at the right moment", () => {
    expect(multiplierAt(0)).toBe(1);
    expect(multiplierAt(crashTimeMs(2))).toBeGreaterThanOrEqual(1.99);
    expect(multiplierAt(crashTimeMs(2))).toBeLessThanOrEqual(2);
  });
});

describe("blackjack", async () => {
  const { handTotal, judge, dealerPlay, isBlackjack } = await import("./games.js");
  // karty: as = 0, dziesiątka = 9, król = 12, piątka = 4, szóstka = 5, siódemka = 6
  const hand = (cards: number[], bet = 10, fromSplit = false) => ({
    cards,
    bet,
    doubled: false,
    done: true,
    fromSplit,
  });
  it("counts aces as 1 or 11", () => {
    expect(handTotal([0, 12])).toEqual({ total: 21, soft: true });
    expect(handTotal([0, 0, 9])).toEqual({ total: 12, soft: false });
    expect(handTotal([0, 5])).toEqual({ total: 17, soft: true });
  });
  it("pays 3:2 for blackjack, but not after a split", () => {
    expect(judge(hand([0, 12]), [9, 6]).returned).toBe(25);
    expect(isBlackjack(hand([0, 12], 10, true))).toBe(false);
    expect(judge(hand([0, 12]), [0, 9]).outcome).toBe("push");
  });
  it("settles wins, pushes, losses and busts", () => {
    expect(judge(hand([9, 8]), [9, 6]).outcome).toBe("win"); // 19 vs 17
    expect(judge(hand([9, 6]), [9, 6]).outcome).toBe("push");
    expect(judge(hand([9, 5]), [9, 6]).outcome).toBe("lose");
    expect(judge(hand([9, 5, 9]), [9, 4, 9]).outcome).toBe("bust"); // gracz przegrywa nawet przy fura krupiera
    expect(judge(hand([9, 5]), [9, 4, 9]).returned).toBe(20);
  });
  it("dealer hits to 16 and stands on every 17", () => {
    const deck = [9, 2];
    expect(handTotal(dealerPlay([9, 4], () => deck.pop()!)).total).toBe(18); // 15 + 3
    expect(dealerPlay([0, 5], () => 9)).toEqual([0, 5]); // miękkie 17: stoi
  });
});

describe("lobby", async () => {
  const { decide, LOBBY_WAIT_MS } = await import("./lobby.js");
  const now = 1_000_000;
  it("startuje od razu, gdy wszyscy obecni są gotowi", () => {
    expect(decide([{ memberId: "a", ready: true }], ["a"], null, now).start).toBe(true);
  });
  it("nieobecny z zakładem bez Gotowy nie blokuje i dostaje zwrot", () => {
    const decision = decide(
      [
        { memberId: "a", ready: true },
        { memberId: "ghost", ready: false },
      ],
      ["a"],
      null,
      now,
    );
    expect(decision.start).toBe(true);
    expect(decision.refund).toEqual(["ghost"]);
  });
  it("nikt nie gotowy: brak odliczania", () => {
    expect(decide([{ memberId: "a", ready: false }], ["a", "b"], now - 99_999, now)).toMatchObject({
      start: false,
      launchAt: null,
    });
  });
  it("obecny bez zakładu albo bez Gotowy: odliczanie, potem start mimo wszystko", () => {
    const bettors = [
      { memberId: "a", ready: true },
      { memberId: "b", ready: false },
    ];
    const first = decide(bettors, ["a", "b", "c"], null, now);
    expect(first).toMatchObject({ start: false, launchAt: now + LOBBY_WAIT_MS, waitingFor: ["b", "c"] });
    expect(decide(bettors, ["a", "b", "c"], first.launchAt, now + 3000)).toMatchObject({
      start: false,
      launchAt: first.launchAt,
    });
    const end = decide(bettors, ["a", "b", "c"], first.launchAt, now + LOBBY_WAIT_MS);
    expect(end).toMatchObject({ start: true, refund: ["b"] });
  });
  it("odliczanie się nie przedłuża, gdy ktoś dochodzi", () => {
    const launchAt = now + 4000;
    expect(decide([{ memberId: "a", ready: true }], ["a", "b", "late"], launchAt, now).launchAt).toBe(launchAt);
  });
  it("gdy reszta też kliknie Gotowy, start przed końcem odliczania", () => {
    expect(
      decide(
        [
          { memberId: "a", ready: true },
          { memberId: "b", ready: true },
        ],
        ["a", "b"],
        now + 9000,
        now,
      ).start,
    ).toBe(true);
  });
});
