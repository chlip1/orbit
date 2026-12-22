import type { Category, Expense, Payment, Snapshot } from "./model";

/** basketId: grupa, w której ten dług powstał i w której trzeba go spłacić (null: cała ekipa) */
export type Transfer = { fromId: string; toId: string; amountCents: number; basketId: string | null };

export type MemberStats = {
  memberId: string;
  /** netto: ile mu należą się inni minus ile sam wisi */
  balanceCents: number;
  /** ile wisi innym, liczone parami (bez przerzucania długów na trzecie osoby) */
  owesCents: number;
  /** ile inni wiszą jemu */
  owedCents: number;
  paidCents: number;
  shareCents: number;
  paidCount: number;
  sentCents: number;
  receivedCents: number;
  debtSince: string | null;
  daysInDebt: number;
  maxDebtCents: number;
  maxDebtDate: string | null;
  repaidEpisodes: number;
  avgDaysToRepay: number | null;
  topCategory: Category | null;
};

type Event = { date: string; createdAt: string; deltas: Map<string, number> };

const DAY_MS = 86_400_000;

export const daysBetween = (from: string, to: string) =>
  Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS));

export const todayIso = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

function expenseDeltas(expense: Expense): Map<string, number> {
  const deltas = new Map<string, number>();
  deltas.set(expense.payerId, (deltas.get(expense.payerId) ?? 0) + expense.amountCents);
  for (const share of expense.shares) deltas.set(share.memberId, (deltas.get(share.memberId) ?? 0) - share.amountCents);
  return deltas;
}

function paymentDeltas(payment: Payment): Map<string, number> {
  return new Map([
    [payment.fromId, payment.amountCents],
    [payment.toId, -payment.amountCents],
  ]);
}

/** Do sald liczą się tylko niezakwestionowane wydatki i potwierdzone spłaty. */
export function counted(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    expenses: snapshot.expenses.filter(expense => expense.disputes.length === 0),
    payments: snapshot.payments.filter(payment => payment.status === "confirmed"),
  };
}

export function events(snapshot: Snapshot): Event[] {
  return [
    ...snapshot.expenses.map(expense => ({ date: expense.date, createdAt: expense.createdAt, deltas: expenseDeltas(expense) })),
    ...snapshot.payments.map(payment => ({ date: payment.date, createdAt: payment.createdAt, deltas: paymentDeltas(payment) })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function balances(snapshot: Snapshot): Map<string, number> {
  const result = new Map(snapshot.members.map(member => [member.id, 0]));
  for (const event of events(snapshot)) {
    for (const [memberId, delta] of event.deltas) result.set(memberId, (result.get(memberId) ?? 0) + delta);
  }
  return result;
}

/**
 * Długi parami: wisisz dokładnie temu, kto za ciebie zapłacił. Łączymy tylko w obrębie pary
 * (A wisi B 50, B wisi A 20 → A wisi B 30). Nic nie przechodzi na trzecią osobę.
 */
export class PairLedger {
  private readonly net = new Map<string, number>();

  /** debtor wisi creditorowi o amount więcej, w obrębie jednej grupy */
  add(debtorId: string, creditorId: string, amount: number, basketId: string | null = null): void {
    if (debtorId === creditorId || amount === 0) return;
    const [low, high] = debtorId < creditorId ? [debtorId, creditorId] : [creditorId, debtorId];
    const key = `${basketId ?? ""}|${low}|${high}`;
    this.net.set(key, (this.net.get(key) ?? 0) + (debtorId === low ? amount : -amount));
  }

  expense(expense: Expense): void {
    for (const share of expense.shares) this.add(share.memberId, expense.payerId, share.amountCents, expense.basketId ?? null);
  }

  payment(payment: Payment): void {
    this.add(payment.toId, payment.fromId, payment.amountCents, payment.basketId ?? null);
  }

  transfers(): Transfer[] {
    const result: Transfer[] = [];
    for (const [key, value] of this.net) {
      if (value === 0) continue;
      const [group, low, high] = key.split("|") as [string, string, string];
      const basketId = group || null;
      result.push(
        value > 0 ? { fromId: low, toId: high, amountCents: value, basketId } : { fromId: high, toId: low, amountCents: -value, basketId },
      );
    }
    return result.sort((a, b) => b.amountCents - a.amountCents || a.fromId.localeCompare(b.fromId));
  }

  owes(memberId: string): number {
    return this.transfers()
      .filter(transfer => transfer.fromId === memberId)
      .reduce((sum, transfer) => sum + transfer.amountCents, 0);
  }

  owed(memberId: string): number {
    return this.transfers()
      .filter(transfer => transfer.toId === memberId)
      .reduce((sum, transfer) => sum + transfer.amountCents, 0);
  }
}

export function pairTransfers(snapshot: Snapshot): Transfer[] {
  const ledger = new PairLedger();
  for (const expense of snapshot.expenses) ledger.expense(expense);
  for (const payment of snapshot.payments) ledger.payment(payment);
  return ledger.transfers();
}

/** Stara metoda: minimalna liczba przelewów z sald netto. Zostaje tylko do porównań w testach. */
export function settle(balanceById: Map<string, number>): Transfer[] {
  const creditors = [...balanceById].filter(([, value]) => value > 0).map(([id, value]) => ({ id, value }));
  const debtors = [...balanceById].filter(([, value]) => value < 0).map(([id, value]) => ({ id, value: -value }));
  const transfers: Transfer[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
    debtors.sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
    const creditor = creditors[0]!;
    const debtor = debtors[0]!;
    const amount = Math.min(creditor.value, debtor.value);
    transfers.push({ fromId: debtor.id, toId: creditor.id, amountCents: amount, basketId: null });
    creditor.value -= amount;
    debtor.value -= amount;
    if (creditor.value === 0) creditors.shift();
    if (debtor.value === 0) debtors.shift();
  }
  return transfers;
}

export function memberStats(snapshot: Snapshot, today = todayIso()): Map<string, MemberStats> {
  const stats = new Map<string, MemberStats>();
  const running = new Map<string, number>();
  const episodeStart = new Map<string, string>();
  const repayDays = new Map<string, number[]>();
  const categoryTotals = new Map<string, Map<Category, number>>();

  for (const member of snapshot.members) {
    running.set(member.id, 0);
    repayDays.set(member.id, []);
    categoryTotals.set(member.id, new Map());
    stats.set(member.id, {
      memberId: member.id,
      balanceCents: 0,
      owesCents: 0,
      owedCents: 0,
      paidCents: 0,
      shareCents: 0,
      paidCount: 0,
      sentCents: 0,
      receivedCents: 0,
      debtSince: null,
      daysInDebt: 0,
      maxDebtCents: 0,
      maxDebtDate: null,
      repaidEpisodes: 0,
      avgDaysToRepay: null,
      topCategory: null,
    });
  }

  for (const expense of snapshot.expenses) {
    const payer = stats.get(expense.payerId);
    if (payer) {
      payer.paidCents += expense.amountCents;
      payer.paidCount += 1;
    }
    for (const share of expense.shares) {
      const member = stats.get(share.memberId);
      if (!member) continue;
      member.shareCents += share.amountCents;
      const totals = categoryTotals.get(share.memberId)!;
      totals.set(expense.category, (totals.get(expense.category) ?? 0) + share.amountCents);
    }
  }

  for (const payment of snapshot.payments) {
    const from = stats.get(payment.fromId);
    const to = stats.get(payment.toId);
    if (from) from.sentCents += payment.amountCents;
    if (to) to.receivedCents += payment.amountCents;
  }

  // Epizody długu liczymy na długu parami: zaczyna się, gdy ktoś zaczyna komuś wisieć, kończy, gdy nie wisi nikomu.
  const pairs = new PairLedger();
  const timeline = [
    ...snapshot.expenses.map(expense => ({ date: expense.date, createdAt: expense.createdAt, apply: () => pairs.expense(expense), touched: [expense.payerId, ...expense.shares.map(share => share.memberId)] })),
    ...snapshot.payments.map(payment => ({ date: payment.date, createdAt: payment.createdAt, apply: () => pairs.payment(payment), touched: [payment.fromId, payment.toId] })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

  for (const event of timeline) {
    event.apply();
    for (const memberId of new Set(event.touched)) {
      const member = stats.get(memberId);
      if (!member) continue;
      const before = running.get(memberId) ?? 0;
      const after = pairs.owes(memberId);
      running.set(memberId, after);
      if (before === 0 && after > 0) episodeStart.set(memberId, event.date);
      if (before > 0 && after === 0) {
        const start = episodeStart.get(memberId);
        if (start) repayDays.get(memberId)!.push(daysBetween(start, event.date));
        episodeStart.delete(memberId);
      }
      if (after > member.maxDebtCents) {
        member.maxDebtCents = after;
        member.maxDebtDate = event.date;
      }
    }
  }

  const net = balances(snapshot);
  for (const member of stats.values()) {
    member.balanceCents = net.get(member.memberId) ?? 0;
    member.owesCents = pairs.owes(member.memberId);
    member.owedCents = pairs.owed(member.memberId);
    const start = episodeStart.get(member.memberId);
    if (member.owesCents > 0 && start) {
      member.debtSince = start;
      member.daysInDebt = daysBetween(start, today);
    }
    const repaid = repayDays.get(member.memberId)!;
    member.repaidEpisodes = repaid.length;
    member.avgDaysToRepay = repaid.length ? Math.round(repaid.reduce((sum, days) => sum + days, 0) / repaid.length) : null;
    const totals = [...categoryTotals.get(member.memberId)!].sort((a, b) => b[1] - a[1]);
    member.topCategory = totals[0]?.[0] ?? null;
  }

  return stats;
}

export function debtorRanking(stats: Map<string, MemberStats>): MemberStats[] {
  return [...stats.values()].sort(
    (a, b) => b.owesCents - a.owesCents || a.owedCents - b.owedCents || b.daysInDebt - a.daysInDebt,
  );
}

/** Jedna liczba na tablicę: ile wisi (na minusie), a jeśli nikomu nie wisi, ile należy się jemu. */
export function standing(stats: MemberStats): number {
  return stats.owesCents > 0 ? -stats.owesCents : stats.owedCents;
}
