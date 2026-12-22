import { counted, pairTransfers, type Transfer } from "./ledger";
import type { Basket, Snapshot } from "./model";

/** „all” to rozliczenie całej ekipy: wpisy bez grupy (basketId null). */
export const CREW = "all";

export const CREW_NAME = "Cała ekipa";

export const basketOf = (groupId: string): string | null => (groupId === CREW ? null : groupId);

export const groupKey = (basketId: string | null | undefined): string => basketId ?? CREW;

/** Do całej ekipy należy każdy, kto ma profil; do grupy tylko osoby z jej składu. */
export function isMemberOf(full: Snapshot, groupId: string, meId: string | null | undefined): boolean {
  if (!meId || !full.members.some(member => member.id === meId)) return false;
  if (groupId === CREW) return true;
  return full.baskets.some(basket => basket.id === groupId && basket.memberIds.includes(meId));
}

/**
 * Dane jednej grupy: jej skład, wydatki, spłaty, dziennik i komentarze.
 * Null, gdy grupy nie ma albo ta osoba do niej nie należy (także admin, który zarządza grupą, ale w niej nie jest).
 */
export function scopeSnapshot(full: Snapshot, groupId: string, meId: string | null | undefined): Snapshot | null {
  if (!isMemberOf(full, groupId, meId)) return null;
  const basketId = basketOf(groupId);
  const basket = basketId ? full.baskets.find(item => item.id === basketId)! : null;
  const inGroup = (id: string | null | undefined) => (id ?? null) === basketId;
  return {
    ...full,
    members: basket ? full.members.filter(member => basket.memberIds.includes(member.id)) : full.members,
    baskets: basket ? [basket] : [],
    expenses: full.expenses.filter(expense => inGroup(expense.basketId)),
    payments: full.payments.filter(payment => inGroup(payment.basketId)),
    log: full.log.filter(entry => inGroup(entry.basketId)),
    comments: full.comments.filter(comment => inGroup(comment.basketId)),
  };
}

/** Moje saldo w jednej grupie liczone parami: plus, gdy mi wiszą, minus, gdy ja wiszę. */
export function standingIn(transfers: Transfer[], basketId: string | null, meId: string): number {
  return transfers
    .filter(transfer => transfer.basketId === basketId)
    .reduce((sum, transfer) => sum + (transfer.toId === meId ? transfer.amountCents : transfer.fromId === meId ? -transfer.amountCents : 0), 0);
}

export type Attention = {
  toConfirm: number;
  rejected: number;
  disputed: number;
  restore: number;
  unread: number;
};

/** Sprawy w grupie, które czekają na mnie (te same co w „Czeka na ciebie”). */
export function attentionIn(scoped: Snapshot, meId: string, seenComment: (subjectId: string) => string): Attention {
  const involves = (subjectId: string) => {
    const expense = scoped.expenses.find(item => item.id === subjectId);
    if (expense) return expense.payerId === meId || expense.shares.some(share => share.memberId === meId);
    const payment = scoped.payments.find(item => item.id === subjectId);
    return Boolean(payment && (payment.fromId === meId || payment.toId === meId));
  };
  return {
    toConfirm: scoped.payments.filter(payment => payment.status === "pending" && payment.toId === meId).length,
    rejected: scoped.payments.filter(payment => payment.status === "rejected" && payment.fromId === meId).length,
    disputed: scoped.expenses.filter(expense => expense.payerId === meId && expense.disputes.length > 0).length,
    restore: scoped.expenses.filter(expense => {
      const mine = expense.disputes.find(dispute => dispute.memberId === meId);
      return Boolean(mine && expense.restoreRequestedAt && expense.restoreRequestedAt > mine.at);
    }).length,
    unread: new Set(
      scoped.comments
        .filter(comment => comment.authorId !== meId && comment.at > seenComment(comment.subjectId) && involves(comment.subjectId))
        .map(comment => comment.subjectId),
    ).size,
  };
}

export const attentionCount = (attention: Attention) =>
  attention.toConfirm + attention.rejected + attention.disputed + attention.restore + attention.unread;

export type GroupSummary = {
  id: string;
  basketId: string | null;
  name: string;
  memberIds: string[];
  spentCents: number;
  standingCents: number;
  attention: number;
  fresh: number;
  lastAt: string | null;
  /** Moje przelewy w tej grupie: ja oddaję (fromId) albo mnie oddają (toId), największe najpierw. */
  mine: Transfer[];
  /** Spłata, na którą czekam albo którą mam potwierdzić, dla danej pary w tej grupie. */
  pendingPairs: string[];
};

/**
 * Lista grup na zakładce Ekipa: tylko te, do których należę. „Cała ekipa” pojawia się, gdy coś w niej jest
 * (wpisy bez grupy). fresh: wpisy innych osób od mojej ostatniej wizyty w grupie.
 */
export function groupSummaries(
  full: Snapshot,
  meId: string,
  seenGroups: Record<string, string>,
  seenComment: (subjectId: string) => string,
): GroupSummary[] {
  if (!full.members.some(member => member.id === meId)) return [];
  const transfers = pairTransfers(counted(full));
  const general = full.expenses.some(expense => !expense.basketId) || full.payments.some(payment => !payment.basketId);
  const groups: { id: string; name: string; memberIds: string[] }[] = [
    ...(general ? [{ id: CREW, name: CREW_NAME, memberIds: full.members.map(member => member.id) }] : []),
    ...full.baskets.filter(basket => basket.memberIds.includes(meId)),
  ];
  return groups
    .map(group => {
      const scoped = scopeSnapshot(full, group.id, meId)!;
      const seen = seenGroups[group.id];
      const lastAt = [...scoped.log.map(entry => entry.at), ...scoped.expenses.map(expense => expense.createdAt)].sort().at(-1) ?? null;
      return {
        id: group.id,
        basketId: basketOf(group.id),
        name: group.name,
        memberIds: group.memberIds,
        spentCents: counted(scoped).expenses.reduce((sum, expense) => sum + expense.amountCents, 0),
        standingCents: standingIn(transfers, basketOf(group.id), meId),
        attention: attentionCount(attentionIn(scoped, meId, seenComment)),
        fresh: seen
          ? new Set([
              ...scoped.log.filter(entry => entry.actorId !== meId && entry.at > seen).map(entry => entry.subjectId),
              ...scoped.expenses.filter(expense => expense.createdBy !== meId && expense.createdAt > seen).map(expense => expense.id),
            ]).size
          : 0,
        lastAt,
        mine: transfers
          .filter(transfer => transfer.basketId === basketOf(group.id) && (transfer.fromId === meId || transfer.toId === meId))
          .sort((a, b) => Number(b.fromId === meId) - Number(a.fromId === meId) || b.amountCents - a.amountCents),
        pendingPairs: scoped.payments.filter(payment => payment.status === "pending").map(payment => pairKey(payment.fromId, payment.toId)),
      };
    })
    .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name, "pl"));
}

/** Grupy, którymi admin zarządza, choć do nich nie należy: widzi nazwę i skład, nigdy wydatków. */
export function managedOnly(full: Snapshot, meId: string, admin: boolean): Basket[] {
  if (!admin) return [];
  return full.baskets.filter(basket => !basket.memberIds.includes(meId));
}

export const pairKey = (fromId: string, toId: string) => `${fromId}>${toId}`;

/** Grupa dla szybkiego „+” bez otwartej grupy: ostatnio otwarta, jeśli nadal w niej jestem, albo jedyna. */
export function quickGroup(groups: GroupSummary[], last: string | null): GroupSummary | null {
  return groups.find(group => group.id === last) ?? (groups.length === 1 ? groups[0]! : null);
}

/** Grupa na wierzch zakładki Ekipa: ostatnio otwarta, a bez niej ta z najświeższym ruchem. */
export function leadGroup(groups: GroupSummary[], last: string | null): GroupSummary | null {
  return quickGroup(groups, last) ?? groups[0] ?? null;
}

/** Najbliższy ruch w grupie: moja spłata albo odbiór, o ile nie czeka już na potwierdzenie. */
export function nextMove(group: GroupSummary, meId: string): { transfer: Transfer; pay: boolean } | null {
  const open = group.mine.find(transfer => !group.pendingPairs.includes(pairKey(transfer.fromId, transfer.toId)));
  return open ? { transfer: open, pay: open.fromId === meId } : null;
}
