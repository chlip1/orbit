import { describe, expect, it } from "vitest";
import {
  addStake,
  dropStake,
  newBook,
  placeBook,
  sameStakes,
  settleBook,
  shortAmount,
  tokensFor,
  totalOf,
  undoBook,
  UNDO_LIMIT,
  type Stakes,
} from "./bets";

type Bet = { on: string; amount: number };
const none: Stakes<Bet> = new Map();
const on = (key: string, amount: number): Bet => ({ on: key, amount });

describe("placing chips", () => {
  it("stacks chips on the same field and counts the whole stake", () => {
    const bets = addStake(addStake(addStake(none, "a", on("a", 50)), "a", on("a", 100)), "b", on("b", 10));
    expect(bets.get("a")).toEqual(on("a", 150));
    expect(totalOf(bets)).toBe(160);
    expect(none.size).toBe(0);
  });

  it("takes one field off and leaves the rest", () => {
    const bets = addStake(addStake(none, "a", on("a", 50)), "b", on("b", 10));
    expect([...dropStake(bets, "a").keys()]).toEqual(["b"]);
    expect(bets.size).toBe(2);
  });

  it("compares stakes regardless of their order", () => {
    const ab = addStake(addStake(none, "a", on("a", 50)), "b", on("b", 10));
    const ba = addStake(addStake(none, "b", on("b", 10)), "a", on("a", 50));
    expect(sameStakes(ab, ba)).toBe(true);
    expect(sameStakes(ab, addStake(ba, "a", on("a", 10)))).toBe(false);
    expect(sameStakes(ab, dropStake(ab, "a"))).toBe(false);
  });
});

describe("undo and clear", () => {
  it("takes chips back one tap at a time", () => {
    const book = placeBook(placeBook(newBook(0), 50), 150);
    const once = undoBook(book);
    expect(once).toEqual({ bets: 50, past: [0], dirty: true });
    const twice = undoBook(once);
    expect(twice).toEqual({ bets: 0, past: [], dirty: true });
    expect(undoBook(twice)).toBe(twice);
  });

  it("brings the stake back after clearing it", () => {
    const cleared = placeBook(placeBook(newBook(0), 150), 0);
    expect(cleared.bets).toBe(0);
    expect(undoBook(cleared).bets).toBe(150);
  });

  it("does not keep an endless history", () => {
    let book = newBook(0);
    for (let tap = 1; tap <= UNDO_LIMIT + 20; tap += 1) book = placeBook(book, tap * 10);
    expect(book.past).toHaveLength(UNDO_LIMIT);
  });
});

describe("the server's answer", () => {
  it("does not overwrite chips that are still on their way", () => {
    const book = placeBook(newBook(0), 50);
    expect(settleBook(book, 0, Object.is)).toBe(book);
  });

  it("keeps the undo steps when the server confirms the same stake", () => {
    const saved = { ...placeBook(newBook(0), 50), dirty: false };
    expect(settleBook(saved, 50, Object.is)).toBe(saved);
  });

  it("forgets the undo steps when the round is settled", () => {
    const saved = { ...placeBook(newBook(0), 50), dirty: false };
    expect(settleBook(saved, 0, Object.is)).toEqual(newBook(0));
  });
});

describe("the chip stack", () => {
  it("shows the stake in the fewest chips, at most five", () => {
    expect(tokensFor(660)).toEqual([500, 100, 50, 10]);
    expect(tokensFor(0)).toEqual([]);
    expect(tokensFor(5000)).toEqual([500, 500, 500, 500, 500]);
    expect(tokensFor(150, 1)).toEqual([100]);
  });

  it("shortens thousands", () => {
    expect([950, 1000, 1500].map(shortAmount)).toEqual(["950", "1k", "1.5k"]);
  });
});
