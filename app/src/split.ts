import type { Expense, Share } from "./model";
import { centsToInput, parseMoney, splitEqually } from "./money";

export type SplitMode = Expense["splitMode"];

export type Split = {
  mode: SplitMode;
  included: ReadonlySet<string>;
  exact: Readonly<Record<string, string>>;
};

export function startSplit(expense: Expense | null, memberIds: string[]): Split {
  if (!expense) return { mode: "equal", included: new Set(memberIds), exact: {} };
  const shares = expense.shares.filter(share => share.amountCents > 0);
  return {
    mode: expense.splitMode,
    included: new Set(shares.map(share => share.memberId)),
    exact: Object.fromEntries(shares.map(share => [share.memberId, centsToInput(share.amountCents)])),
  };
}

const typedCents = (split: Split, memberId: string) => parseMoney(split.exact[memberId] ?? "") ?? 0;

export function sharesOf(split: Split, amountCents: number, memberIds: string[]): Share[] {
  if (split.mode === "equal") return splitEqually(amountCents, memberIds.filter(id => split.included.has(id)));
  return memberIds.map(memberId => ({ memberId, amountCents: typedCents(split, memberId) })).filter(share => share.amountCents > 0);
}

/** Switching the mode keeps what is on the screen: equal parts become the starting amounts, typed amounts pick the people. */
export function switchMode(split: Split, mode: SplitMode, amountCents: number, memberIds: string[]): Split {
  if (mode === split.mode) return split;
  const shares = sharesOf(split, amountCents, memberIds);
  if (mode === "exact") return { ...split, mode, exact: Object.fromEntries(shares.filter(share => share.amountCents > 0).map(share => [share.memberId, centsToInput(share.amountCents)])) };
  return { ...split, mode, included: new Set(shares.length > 0 ? shares.map(share => share.memberId) : memberIds) };
}

export function toggleMember(split: Split, memberId: string): Split {
  const included = new Set(split.included);
  if (!included.delete(memberId)) included.add(memberId);
  return { ...split, included };
}

/** The missing rest goes to the people without an amount, or to everyone when all of them already have one. */
export function shareRest(split: Split, amountCents: number, memberIds: string[]): Split {
  const rest = amountCents - sharesOf(split, amountCents, memberIds).reduce((sum, share) => sum + share.amountCents, 0);
  if (rest <= 0) return split;
  const empty = memberIds.filter(id => typedCents(split, id) === 0);
  const parts = splitEqually(rest, empty.length > 0 ? empty : memberIds);
  return { ...split, exact: { ...split.exact, ...Object.fromEntries(parts.map(part => [part.memberId, centsToInput(typedCents(split, part.memberId) + part.amountCents)])) } };
}
