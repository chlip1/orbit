import { z } from "zod";
import type { Basket, Comment, Expense, LogAction, LogEntry, Payment } from "@orbit/protocol";

export type {
  Basket,
  Comment,
  Dispute,
  Expense,
  LogAction,
  LogEntry,
  Member,
  Payment,
  PaymentStatus,
} from "@orbit/protocol";

export const CATEGORIES = ["food", "drinks", "transport", "stay", "tickets", "shopping", "other"] as const;

export const id = z.string().regex(/^[a-z0-9-]{8,40}$/);
const cents = z.number().int().min(1).max(100_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Dowód zakupu albo przelewu: JPEG wgrany przez autora pod jego własnym prefiksem. */
export const receiptKey = z.string().regex(/^media\/receipts\/[a-z0-9-]+\/[a-z0-9-]+\.jpg$/);

export const memberPatch = z.object({
  name: z.string().trim().min(1).max(30).optional(),
  photoKey: z
    .string()
    .regex(/^media\/[a-z0-9-]+\/[a-z0-9-]+\.jpg$/)
    .nullable()
    .optional(),
});

export const expenseInput = z.object({
  title: z.string().trim().min(1).max(80),
  amountCents: cents,
  payerId: id,
  date: isoDate,
  category: z.enum(CATEGORIES),
  splitMode: z.enum(["equal", "exact"]),
  shares: z
    .array(z.object({ memberId: id, amountCents: z.number().int().min(0).max(100_000_000) }))
    .min(1)
    .max(50),
  receiptKey,
  /** null albo brak: koszyk ogólny */
  basketId: id.nullable().optional(),
});

export const basketInput = z.object({
  name: z.string().trim().min(1).max(40),
  memberIds: z.array(id).min(2).max(50),
});

export const paymentInput = z.object({
  fromId: id,
  toId: id,
  amountCents: cents,
  date: isoDate,
  proofKey: receiptKey.nullable().optional(),
  /** spłata należy do tej samej grupy co dług; null: cała ekipa */
  basketId: id.nullable().optional(),
});

export const resubmitInput = z.object({ proofKey: receiptKey.nullable().optional() });

export const disputeInput = z.object({
  reason: z.string().trim().min(3).max(200),
});

export const newUserInput = z.object({
  login: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{2,30}$/),
  name: z.string().trim().min(1).max(30),
});

export const commentInput = z.object({
  subjectKind: z.enum(["expense", "payment"]),
  subjectId: z.string().min(8).max(80),
  text: z.string().trim().min(1).max(500),
});

export function expenseProblem(expense: z.infer<typeof expenseInput>, memberIds: Set<string>): string | null {
  if (!memberIds.has(expense.payerId)) return "unknown_payer";
  const seen = new Set<string>();
  let sum = 0;
  for (const share of expense.shares) {
    if (!memberIds.has(share.memberId)) return "unknown_member";
    if (seen.has(share.memberId)) return "duplicate_member";
    seen.add(share.memberId);
    sum += share.amountCents;
  }
  if (sum !== expense.amountCents) return "shares_do_not_add_up";
  return null;
}

export function paymentProblem(payment: z.infer<typeof paymentInput>, memberIds: Set<string>): string | null {
  if (!memberIds.has(payment.fromId) || !memberIds.has(payment.toId)) return "unknown_member";
  if (payment.fromId === payment.toId) return "same_member";
  return null;
}

/** Stare rekordy bez nowych pól traktujemy jak potwierdzone i bez sporów. */
export function normalizeExpense(raw: Expense): Expense {
  return {
    ...raw,
    receiptKey: raw.receiptKey ?? null,
    disputes: raw.disputes ?? [],
    basketId: raw.basketId ?? null,
    restoreRequestedAt: raw.restoreRequestedAt ?? null,
  };
}

export function normalizePayment(raw: Payment): Payment {
  return {
    ...raw,
    proofKey: raw.proofKey ?? null,
    status: raw.status ?? "confirmed",
    confirmedAt: raw.confirmedAt ?? (raw.status === "pending" || raw.status === "rejected" ? null : raw.createdAt),
    rejectedAt: raw.rejectedAt ?? null,
    basketId: raw.basketId ?? null,
  };
}

/**
 * Kto może usunąć spłatę:
 * - oczekującą: dłużnik (wycofuje) albo odbiorca (odrzuca),
 * - potwierdzoną: tylko dłużnik, bo to podnosi wyłącznie jego własny dług.
 */
export function paymentRemoval(payment: Payment, actorId: string): LogAction | null {
  if (payment.status === "pending" || payment.status === "rejected") {
    // odbiorca nie kasuje, tylko odrzuca (spłata zostaje z dyskusją); dłużnik może wycofać
    if (actorId === payment.toId) return payment.status === "pending" ? "payment.reject" : null;
    if (actorId === payment.fromId) return "payment.cancel";
    return null;
  }
  return actorId === payment.fromId ? "payment.withdraw" : null;
}

/** Wydatek w koszyku może dotyczyć tylko jego członków. */
export function basketProblem(
  expense: { payerId: string; shares: { memberId: string }[] },
  basket: Basket,
): string | null {
  const members = new Set(basket.memberIds);
  if (!members.has(expense.payerId)) return "payer_not_in_basket";
  if (expense.shares.some(share => !members.has(share.memberId))) return "member_not_in_basket";
  return null;
}

/**
 * Prywatność grup: każdy dostaje tylko grupy, do których należy, i tylko ich wydatki, spłaty i wpisy dziennika.
 * Rzeczy bez grupy (cała ekipa) widzą wszyscy.
 */
export function visibleTo<
  S extends { baskets: Basket[]; expenses: Expense[]; payments: Payment[]; log: LogEntry[]; comments?: Comment[] },
>(snapshot: S, actorId: string, admin = false): S {
  const mine = new Set(snapshot.baskets.filter(basket => basket.memberIds.includes(actorId)).map(basket => basket.id));
  const existing = new Set(snapshot.baskets.map(basket => basket.id));
  const sees = (basketId: string | null | undefined) => !basketId || mine.has(basketId);
  return {
    ...snapshot,
    // admin widzi nazwy i składy wszystkich grup, żeby nimi zarządzać, ale nie ich wydatki
    baskets: admin ? snapshot.baskets : snapshot.baskets.filter(basket => mine.has(basket.id)),
    expenses: snapshot.expenses.filter(expense => sees(expense.basketId)),
    payments: snapshot.payments.filter(payment => sees(payment.basketId)),
    comments: (snapshot.comments ?? []).filter(comment => sees(comment.basketId)),
    // wpisy usuniętej grupy zostają tylko u osoby, która je zrobiła
    log: snapshot.log.filter(
      entry => sees(entry.basketId) || (!existing.has(entry.basketId!) && entry.actorId === actorId),
    ),
  };
}
