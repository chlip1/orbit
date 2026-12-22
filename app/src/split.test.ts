import { describe, expect, it } from "vitest";
import type { Expense } from "./model";
import { sharesOf, shareRest, startSplit, switchMode, toggleMember, type Split } from "./split";

const IDS = ["ela", "jarema", "mietek"];

const exact = (amounts: Record<string, string>): Split => ({ mode: "exact", included: new Set(IDS), exact: amounts });

const total = (split: Split, amountCents: number) => sharesOf(split, amountCents, IDS).reduce((sum, share) => sum + share.amountCents, 0);

describe("the split of an expense", () => {
  it("starts equal for everyone and always adds up to the last grosz", () => {
    const split = startSplit(null, IDS);
    expect(sharesOf(split, 10000, IDS).map(share => share.amountCents)).toEqual([3334, 3333, 3333]);
    expect(total(split, 10000)).toBe(10000);
  });

  it("opens a saved expense the way it was split", () => {
    const saved = { splitMode: "exact", shares: [{ memberId: "ela", amountCents: 1250 }, { memberId: "mietek", amountCents: 0 }] } as Expense;
    const split = startSplit(saved, IDS);
    expect(split.exact).toEqual({ ela: "12,50" });
    expect(sharesOf(split, 1250, IDS)).toEqual([{ memberId: "ela", amountCents: 1250 }]);
  });

  it("takes a person out and back in, without touching the split it was given", () => {
    const start = startSplit(null, IDS);
    for (const id of IDS) {
      const without = toggleMember(start, id);
      expect(sharesOf(without, 9000, IDS).map(share => share.memberId)).toEqual(IDS.filter(item => item !== id));
      expect(sharesOf(toggleMember(without, id), 9000, IDS)).toHaveLength(IDS.length);
    }
    expect(start.included.size).toBe(IDS.length);
  });

  it("carries the visible amounts over when the mode changes", () => {
    const pair = toggleMember(startSplit(null, IDS), "mietek");
    const typed = switchMode(pair, "exact", 9000, IDS);
    expect(typed.exact).toEqual({ ela: "45", jarema: "45" });
    const back = switchMode(typed, "equal", 9000, IDS);
    expect([...back.included]).toEqual(["ela", "jarema"]);
    expect([...switchMode(exact({}), "equal", 9000, IDS).included]).toEqual(IDS);
  });

  it("gives the rest to the people without an amount, or to everyone", () => {
    const partial = shareRest(exact({ ela: "50" }), 10000, IDS);
    expect(partial.exact).toEqual({ ela: "50", jarema: "25", mietek: "25" });
    const all = shareRest(exact({ ela: "10", jarema: "10", mietek: "10" }), 6000, IDS);
    expect(all.exact).toEqual({ ela: "20", jarema: "20", mietek: "20" });
    expect(total(all, 6000)).toBe(6000);
  });

  it("leaves amounts above the total alone", () => {
    const over = exact({ ela: "80", jarema: "40" });
    expect(shareRest(over, 10000, IDS)).toBe(over);
  });
});
