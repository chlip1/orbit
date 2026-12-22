import { describe, expect, it } from "vitest";
import {
  betKey,
  chipPosition,
  covers,
  describeBet,
  GRID_H,
  inZone,
  oddsOf,
  RAIL,
  ROW_H,
  ZERO_H,
  zoneAt,
  zonesFor,
  type BetMode,
  type TableBet,
} from "./rouletteBets";

const numbersOf = (bet: TableBet | undefined) => bet?.numbers?.join("-");
const rowMid = (r: number) => ZERO_H + (r + 0.5) * ROW_H;
const rowLine = (r: number) => ZERO_H + r * ROW_H;
const MODES: BetMode[] = ["single", "split", "street", "corner", "six", "zero"];

const LEGAL = (() => {
  const sets: number[][] = [];
  for (let n = 1; n <= 36; n++) {
    if (n % 3 !== 0) sets.push([n, n + 1]);
    if (n <= 33) sets.push([n, n + 3]);
    if (n % 3 !== 0 && n <= 32) sets.push([n, n + 1, n + 3, n + 4]);
  }
  sets.push([0, 1], [0, 2], [0, 3]);
  for (let row = 0; row < 12; row++) sets.push([3 * row + 1, 3 * row + 2, 3 * row + 3]);
  for (let row = 0; row < 11; row++) sets.push([1, 2, 3, 4, 5, 6].map(offset => 3 * row + offset));
  sets.push([0, 1, 2], [0, 2, 3], [0, 1, 2, 3]);
  return new Set(sets.map(numbers => numbers.join("-")));
})();

describe("roulette zero", () => {
  it("spans all three columns and sits centred above them", () => {
    const zero = zoneAt("single", 0.5, ZERO_H / 2)!;
    expect(zero.bet).toEqual({ type: "straight", value: 0 });
    expect(zero.box).toEqual({ x0: 0, x1: 1, y0: 0, y1: ZERO_H });
    expect(chipPosition(zero.bet)).toEqual({ x: 0.5, y: ZERO_H / 2 });
    expect(zoneAt("single", 0.02, 4)?.bet.value).toBe(0);
    expect(zoneAt("single", 0.98, ZERO_H - 1)?.bet.value).toBe(0);
  });

  it("puts every number below the zero in its column and row", () => {
    expect(zoneAt("single", 0.1, rowMid(0))?.bet.value).toBe(1);
    expect(zoneAt("single", 0.5, rowMid(0))?.bet.value).toBe(2);
    expect(zoneAt("single", 0.9, rowMid(0))?.bet.value).toBe(3);
    expect(zoneAt("single", 0.5, rowMid(11))?.bet.value).toBe(35);
    expect(zoneAt("single", 0.5, GRID_H + 1)).toBeNull();
  });
});

describe("roulette touch zones", () => {
  it("offers only bets the server accepts, each once", () => {
    for (const mode of MODES.filter(mode => mode !== "single")) {
      const keys = zonesFor(mode).map(zone => numbersOf(zone.bet)!);
      expect(new Set(keys).size, mode).toBe(keys.length);
      for (const key of keys) expect(LEGAL.has(key), `${mode} ${key}`).toBe(true);
    }
    const all = MODES.filter(mode => mode !== "single").flatMap(mode => zonesFor(mode).map(zone => numbersOf(zone.bet)!));
    expect(new Set(all)).toEqual(LEGAL);
  });

  it("hits its own zone at its centre and at its chip in every mode", () => {
    for (const mode of MODES) {
      for (const zone of zonesFor(mode)) {
        const centre = { x: (zone.box.x0 + zone.box.x1) / 2, y: (zone.box.y0 + zone.box.y1) / 2 };
        expect(zoneAt(mode, centre.x, centre.y)?.id, `${mode} ${zone.id} centre`).toBe(zone.id);
        expect(inZone(zone, zone.x, zone.y), `${mode} ${zone.id} chip`).toBe(true);
        expect(chipPosition(zone.bet), `${mode} ${zone.id}`).toEqual({ x: zone.x, y: zone.y });
      }
    }
  });

  it("never lets two zones of one mode claim the same point", () => {
    for (const mode of MODES) {
      for (let x = RAIL + 0.005; x < 1; x += 1 / 60) {
        for (let y = 1; y < GRID_H; y += 5) {
          const claims = zonesFor(mode).filter(zone => inZone(zone, x, y));
          expect(claims.length, `${mode} at ${x.toFixed(3)},${y}`).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("splits on the line between two numbers, sideways and up-down", () => {
    expect(numbersOf(zoneAt("split", 1 / 3, rowMid(0))?.bet)).toBe("1-2");
    expect(numbersOf(zoneAt("split", 2 / 3, rowMid(2))?.bet)).toBe("8-9");
    expect(numbersOf(zoneAt("split", 1 / 6, rowLine(1))?.bet)).toBe("1-4");
    expect(numbersOf(zoneAt("split", 0.5, rowLine(11))?.bet)).toBe("32-35");
    expect(numbersOf(zoneAt("split", 1 / 3 + 0.04, rowMid(4) + 6)?.bet)).toBe("13-14");
    expect(zoneAt("split", 0.02, rowMid(4))).toBeNull();
  });

  it("splits the zero with the number right under it", () => {
    expect(numbersOf(zoneAt("split", 1 / 6, ZERO_H)?.bet)).toBe("0-1");
    expect(numbersOf(zoneAt("split", 0.5, ZERO_H - 10)?.bet)).toBe("0-2");
    expect(numbersOf(zoneAt("split", 5 / 6, ZERO_H + 10)?.bet)).toBe("0-3");
  });

  it("takes a street anywhere in the row, the chip on the outer edge", () => {
    expect(numbersOf(zoneAt("street", 0.9, rowMid(0))?.bet)).toBe("1-2-3");
    expect(numbersOf(zoneAt("street", RAIL / 2, rowMid(6))?.bet)).toBe("19-20-21");
    expect(chipPosition({ type: "numbers", numbers: [19, 20, 21] })).toEqual({ x: 0, y: rowMid(6) });
    expect(zoneAt("street", 0.5, ZERO_H / 2)).toBeNull();
  });

  it("takes the nearest crossing for a corner", () => {
    expect(numbersOf(zoneAt("corner", 1 / 3, rowLine(1))?.bet)).toBe("1-2-4-5");
    expect(numbersOf(zoneAt("corner", 2 / 3, rowLine(1))?.bet)).toBe("2-3-5-6");
    expect(numbersOf(zoneAt("corner", 0.9, rowMid(11))?.bet)).toBe("32-33-35-36");
    expect(numbersOf(zoneAt("corner", 0.4, rowLine(5) + 20)?.bet)).toBe("13-14-16-17");
  });

  it("takes the line between two rows for a six line", () => {
    expect(numbersOf(zoneAt("six", 0, rowLine(1))?.bet)).toBe("1-2-3-4-5-6");
    expect(numbersOf(zoneAt("six", 0.7, rowLine(11) + 4)?.bet)).toBe("31-32-33-34-35-36");
  });

  it("lines the zero bets up along the zero's edge, first four on the outer corner", () => {
    const along = [RAIL / 2, 1 / 6, 1 / 3, 0.5, 2 / 3, 5 / 6].map(x => numbersOf(zoneAt("zero", x, ZERO_H)?.bet));
    expect(along).toEqual(["0-1-2-3", "0-1", "0-1-2", "0-2", "0-2-3", "0-3"]);
    expect(chipPosition({ type: "numbers", numbers: [0, 1, 2, 3] })).toEqual({ x: 0, y: ZERO_H });
  });
});

describe("roulette bet preview", () => {
  it("names each bet with its payout", () => {
    const cases: [TableBet, string, string][] = [
      [{ type: "straight", value: 17 }, "Liczba 17", "35:1"],
      [{ type: "numbers", numbers: [8, 11] }, "Split 8/11", "17:1"],
      [{ type: "numbers", numbers: [7, 8, 9] }, "Ulica 7–9", "11:1"],
      [{ type: "numbers", numbers: [0, 1, 2] }, "Trio 0/1/2", "11:1"],
      [{ type: "numbers", numbers: [1, 2, 4, 5] }, "Narożnik 1/2/4/5", "8:1"],
      [{ type: "numbers", numbers: [0, 1, 2, 3] }, "Pierwsza czwórka 0/1/2/3", "8:1"],
      [{ type: "numbers", numbers: [13, 14, 15, 16, 17, 18] }, "Six line 13–18", "5:1"],
      [{ type: "dozen", value: 2 }, "Tuzin 13–24", "2:1"],
      [{ type: "column", value: 3 }, "Kolumna 3", "2:1"],
      [{ type: "red" }, "Czerwone", "1:1"],
    ];
    for (const [bet, name, odds] of cases) {
      expect(describeBet(bet)).toBe(name);
      expect(oddsOf(bet)).toBe(odds);
    }
  });

  it("marks the numbers a bet covers", () => {
    const covered = (bet: TableBet) => Array.from({ length: 37 }, (_, n) => n).filter(n => covers(bet, n));
    expect(covered({ type: "column", value: 1 })).toEqual([1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34]);
    expect(covered({ type: "numbers", numbers: [0, 2, 3] })).toEqual([0, 2, 3]);
    expect(covered({ type: "odd" })).not.toContain(0);
    expect(covered({ type: "red" })).toHaveLength(18);
  });

  it("keys a bet the same way whatever the order of its numbers", () => {
    expect(betKey({ type: "numbers", numbers: [5, 2, 4, 1] })).toBe(betKey({ type: "numbers", numbers: [1, 2, 4, 5] }));
  });
});
