/** Najwięcej żetonów w jednym przydziale; tyle samo przyjmuje serwer. */
export const CHIPS_MAX = 1_000_000;

export type ChipsMode = "give" | "take";

export type ChipsDraft = { mode: ChipsMode; amount: string };

export const chipsWord = (count: number) => {
  const abs = Math.abs(count);
  if (abs === 1) return "żeton";
  const last = abs % 10;
  const teen = abs % 100 >= 12 && abs % 100 <= 14;
  return last >= 2 && last <= 4 && !teen ? "żetony" : "żetonów";
};

export const formatChips = (count: number) => count.toLocaleString("pl-PL");

/** Wpis z klawiatury żetonów: same cyfry, bez zer na początku, najwyżej milion. */
export function pressChips(current: string, key: string): string {
  if (key === "del") return current.slice(0, -1);
  if (!/^\d+$/.test(key)) return current;
  const next = `${current}${key}`.replace(/^0+/, "");
  return Number(next) > CHIPS_MAX ? current : next;
}

export function signedDelta(draft: ChipsDraft): number {
  const amount = Number(draft.amount || 0);
  return draft.mode === "give" ? amount : -amount;
}

/** Szybki kafel dodaje się do zmiany ze znakiem: −100 przy „daj 500” daje „daj 400”, przy zerze „odejmij 100”. */
export function addTile(draft: ChipsDraft, tile: number): ChipsDraft {
  const delta = Math.max(-CHIPS_MAX, Math.min(CHIPS_MAX, signedDelta(draft) + tile));
  if (delta === 0) return { mode: draft.mode, amount: "" };
  return { mode: delta > 0 ? "give" : "take", amount: String(Math.abs(delta)) };
}

/** Co blokuje zapis albo null. Serwer nie pozwala zejść poniżej zera, więc odjąć można najwyżej całe saldo. */
export function chipsProblem(delta: number, balance: number, name: string): string | null {
  if (delta === 0) return "Wpisz liczbę żetonów";
  if (Math.abs(delta) > CHIPS_MAX) return "Najwyżej milion naraz";
  if (delta < 0 && -delta > balance) return balance > 0 ? `${name} ma tylko ${formatChips(balance)}` : `${name} nie ma żetonów`;
  return null;
}

const SOFT = /(si|zi|ci|ni|dzi)a$/;

/**
 * Celownik imienia do przycisku („Daj Eli”, „Daj Jaremie”, „Daj Mietkowi”). Zwraca null, gdy reguła nie jest pewna,
 * wtedy przycisk mówi to bez odmiany.
 */
export function dative(full: string): string | null {
  const name = full.trim().split(/\s+/)[0] ?? "";
  if (!/^\p{Lu}\p{Ll}+$/u.test(name) || name.length < 3) return null;
  const lower = name.toLowerCase();
  if (SOFT.test(lower)) return name.slice(0, -1);
  if (lower.endsWith("ia")) return `${name.slice(0, -1)}i`;
  if (/[aeiouy]ja$/.test(lower)) return `${name.slice(0, -2)}i`;
  if (lower.endsWith("ja")) return `${name.slice(0, -1)}i`;
  const feminine: [string, string][] = [
    ["la", "li"],
    ["ka", "ce"],
    ["ga", "dze"],
    ["ta", "cie"],
    ["da", "dzie"],
    ["ra", "rze"],
    ["na", "nie"],
    ["ma", "mie"],
    ["ba", "bie"],
    ["wa", "wie"],
    ["sa", "sie"],
    ["za", "zie"],
    ["pa", "pie"],
  ];
  for (const [end, swap] of feminine) if (lower.endsWith(end)) return `${name.slice(0, -end.length)}${swap}`;
  if (lower.endsWith("a")) return null;
  if (/[^aeiouy]ek$/.test(lower)) return `${name.slice(0, -2)}kowi`;
  if (lower.endsWith("eł")) return `${name.slice(0, -2)}łowi`;
  if (/[bcdfghjklłmnprstwzż]$/.test(lower) && !/(ec|iel|iek)$/.test(lower)) return `${name}owi`;
  return null;
}

/** Główny przycisk arkusza: „Daj Eli 500”, „Odejmij Jaremie 100”. */
export function grantLabel(delta: number, name: string): string {
  const verb = delta < 0 ? "Odejmij" : "Daj";
  const amount = formatChips(Math.abs(delta));
  const to = dative(name);
  return to ? `${verb} ${to} ${amount}` : `${verb} ${amount}: ${name.trim().split(/\s+/)[0]}`;
}

export type GrantOutcome = { done: string[]; failed: { memberId: string; error: unknown } | null; rest: string[] };

/**
 * „Daj wszystkim” bez nowego API: po jednym wywołaniu na osobę, po kolei. Przy pierwszym błędzie staje,
 * żeby nie dokładać nikomu dwa razy; `rest` to ci, którym jeszcze nic nie dano (z tym, przy którym się nie udało).
 */
export async function grantInTurn(
  memberIds: readonly string[],
  call: (memberId: string) => Promise<void>,
  onStep: (memberId: string, index: number) => void = () => undefined,
  stopped: () => boolean = () => false,
): Promise<GrantOutcome> {
  const done: string[] = [];
  for (const [index, memberId] of memberIds.entries()) {
    if (stopped()) return { done, failed: null, rest: memberIds.slice(index) };
    try {
      await call(memberId);
      done.push(memberId);
      onStep(memberId, index);
    } catch (error) {
      return { done, failed: { memberId, error }, rest: memberIds.slice(index) };
    }
  }
  return { done, failed: null, rest: [] };
}
