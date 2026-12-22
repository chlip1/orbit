import type { CasinoBet } from "../api";
import { RED } from "./RouletteWheel";

export type TableBet = Omit<CasinoBet, "amount">;
export type BetMode = "single" | "split" | "street" | "corner" | "six" | "zero";

export const ZERO_H = 56;
export const ROW_H = 48;
export const GRID_H = ZERO_H + 12 * ROW_H;
export const RAIL = -0.07;

export type Zone = {
  id: string;
  bet: TableBet;
  x: number;
  y: number;
  box: { x0: number; x1: number; y0: number; y1: number };
  diamond?: boolean;
};

const col = (n: number) => (n - 1) % 3;
const row = (n: number) => Math.floor((n - 1) / 3);
const rowTop = (r: number) => ZERO_H + r * ROW_H;
const sorted = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

export const betKey = (bet: TableBet) =>
  `${bet.type}:${bet.value ?? ""}:${bet.numbers ? sorted(bet.numbers).join("-") : ""}`;

export function chipPosition(bet: TableBet): { x: number; y: number } | null {
  if (bet.type === "straight") {
    const n = bet.value ?? 0;
    return n === 0 ? { x: 0.5, y: ZERO_H / 2 } : { x: (col(n) + 0.5) / 3, y: rowTop(row(n)) + ROW_H / 2 };
  }
  if (bet.type !== "numbers" || !bet.numbers) return null;
  const numbers = sorted(bet.numbers);
  const a = numbers[0]!;
  const b = numbers[1]!;
  switch (numbers.length) {
    case 2:
      if (a === 0) return { x: (col(b) + 0.5) / 3, y: ZERO_H };
      if (b - a === 1) return { x: (col(a) + 1) / 3, y: rowTop(row(a)) + ROW_H / 2 };
      return { x: (col(a) + 0.5) / 3, y: rowTop(row(a) + 1) };
    case 3:
      if (a === 0) return { x: numbers[2] === 2 ? 1 / 3 : 2 / 3, y: ZERO_H };
      return { x: 0, y: rowTop(row(a)) + ROW_H / 2 };
    case 4:
      if (a === 0) return { x: 0, y: ZERO_H };
      return { x: (col(a) + 1) / 3, y: rowTop(row(a) + 1) };
    case 6:
      return { x: 0, y: rowTop(row(a) + 1) };
    default:
      return null;
  }
}

const numbersZone = (numbers: number[], box: Zone["box"], diamond = false): Zone => {
  const bet: TableBet = { type: "numbers", numbers: sorted(numbers) };
  const at = chipPosition(bet)!;
  return { id: numbers.join("-"), bet, ...at, box, diamond };
};

const diamondAt = (x: number, y: number) => ({ x0: x - 1 / 6, x1: x + 1 / 6, y0: y - ROW_H / 2, y1: y + ROW_H / 2 });

function build(mode: BetMode): Zone[] {
  const zones: Zone[] = [];
  const range = (count: number) => Array.from({ length: count }, (_, index) => index);
  switch (mode) {
    case "single":
      zones.push({ id: "0", bet: { type: "straight", value: 0 }, x: 0.5, y: ZERO_H / 2, box: { x0: 0, x1: 1, y0: 0, y1: ZERO_H } });
      for (let n = 1; n <= 36; n++) {
        const at = chipPosition({ type: "straight", value: n })!;
        const box = { x0: col(n) / 3, x1: (col(n) + 1) / 3, y0: rowTop(row(n)), y1: rowTop(row(n) + 1) };
        zones.push({ id: String(n), bet: { type: "straight", value: n }, ...at, box });
      }
      break;
    case "split":
      for (const n of [1, 2, 3]) zones.push(numbersZone([0, n], diamondAt((col(n) + 0.5) / 3, ZERO_H), true));
      for (let n = 1; n <= 36; n++) {
        if (n % 3 !== 0) zones.push(numbersZone([n, n + 1], diamondAt((col(n) + 1) / 3, rowTop(row(n)) + ROW_H / 2), true));
        if (n <= 33) zones.push(numbersZone([n, n + 3], diamondAt((col(n) + 0.5) / 3, rowTop(row(n) + 1)), true));
      }
      break;
    case "street":
      for (const r of range(12)) {
        zones.push(numbersZone([3 * r + 1, 3 * r + 2, 3 * r + 3], { x0: RAIL, x1: 1, y0: rowTop(r), y1: rowTop(r + 1) }));
      }
      break;
    case "corner":
      for (const r of range(11)) {
        const y0 = r === 0 ? ZERO_H : rowTop(r) + ROW_H / 2;
        const y1 = r === 10 ? GRID_H : rowTop(r + 1) + ROW_H / 2;
        for (const c of [0, 1]) {
          const a = 3 * r + c + 1;
          zones.push(numbersZone([a, a + 1, a + 3, a + 4], { x0: c === 0 ? RAIL : 0.5, x1: c === 0 ? 0.5 : 1, y0, y1 }));
        }
      }
      break;
    case "six":
      for (const r of range(11)) {
        const y0 = r === 0 ? ZERO_H : rowTop(r) + ROW_H / 2;
        const y1 = r === 10 ? GRID_H : rowTop(r + 1) + ROW_H / 2;
        zones.push(numbersZone([1, 2, 3, 4, 5, 6].map(offset => 3 * r + offset), { x0: RAIL, x1: 1, y0, y1 }));
      }
      break;
    case "zero": {
      const edges = [RAIL, 0.09, 0.25, 5 / 12, 7 / 12, 0.75, 1];
      const sets = [[0, 1, 2, 3], [0, 1], [0, 1, 2], [0, 2], [0, 2, 3], [0, 3]];
      sets.forEach((numbers, index) => {
        zones.push(numbersZone(numbers, { x0: edges[index]!, x1: edges[index + 1]!, y0: ZERO_H * 0.35, y1: ZERO_H + ROW_H / 2 }));
      });
      break;
    }
  }
  return zones;
}

const ZONES = Object.fromEntries((["single", "split", "street", "corner", "six", "zero"] as const).map(mode => [mode, build(mode)])) as Record<
  BetMode,
  Zone[]
>;

export const zonesFor = (mode: BetMode): Zone[] => ZONES[mode];

export function inZone(zone: Zone, x: number, y: number): boolean {
  const { x0, x1, y0, y1 } = zone.box;
  if (x < x0 || x >= x1 || y < y0 || y >= y1) return false;
  if (!zone.diamond) return true;
  return Math.abs(x - zone.x) / ((x1 - x0) / 2) + Math.abs(y - zone.y) / ((y1 - y0) / 2) < 1;
}

export function zoneAt(mode: BetMode, x: number, y: number): Zone | null {
  return ZONES[mode].find(zone => inZone(zone, x, y)) ?? null;
}

export function covers(bet: TableBet, n: number): boolean {
  const red = n > 0 && RED.has(n);
  switch (bet.type) {
    case "straight":
      return bet.value === n;
    case "red":
      return red;
    case "black":
      return n > 0 && !red;
    case "even":
      return n > 0 && n % 2 === 0;
    case "odd":
      return n % 2 === 1;
    case "low":
      return n >= 1 && n <= 18;
    case "high":
      return n >= 19;
    case "dozen":
      return n > 0 && Math.ceil(n / 12) === bet.value;
    case "column":
      return n > 0 && ((n - 1) % 3) + 1 === bet.value;
    case "numbers":
      return bet.numbers?.includes(n) ?? false;
  }
}

export function oddsOf(bet: TableBet): string {
  if (bet.type === "straight") return "35:1";
  if (bet.type === "dozen" || bet.type === "column") return "2:1";
  if (bet.type !== "numbers") return "1:1";
  return `${36 / (bet.numbers?.length ?? 36) - 1}:1`;
}

const OUTSIDE: Record<string, string> = {
  red: "Czerwone",
  black: "Czarne",
  even: "Parzyste",
  odd: "Nieparzyste",
  low: "1–18",
  high: "19–36",
};

export function describeBet(bet: TableBet): string {
  if (bet.type === "straight") return `Liczba ${bet.value}`;
  if (bet.type === "dozen") return `Tuzin ${(bet.value ?? 1) * 12 - 11}–${(bet.value ?? 1) * 12}`;
  if (bet.type === "column") return `Kolumna ${bet.value}`;
  if (bet.type !== "numbers") return OUTSIDE[bet.type] ?? bet.type;
  const numbers = sorted(bet.numbers ?? []);
  const list = numbers.join("/");
  if (numbers.length === 2) return `Split ${list}`;
  if (numbers.length === 3) return numbers[0] === 0 ? `Trio ${list}` : `Ulica ${numbers[0]}–${numbers[2]}`;
  if (numbers.length === 4) return numbers[0] === 0 ? "Pierwsza czwórka 0/1/2/3" : `Narożnik ${list}`;
  return `Six line ${numbers[0]}–${numbers[5]}`;
}
