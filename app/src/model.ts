import type { Category } from "@orbit/protocol";

export type {
  Basket,
  BasketDraft,
  Category,
  Comment,
  Dispute,
  Expense,
  ExpenseDraft,
  LogAction,
  LogEntry,
  Member,
  Payment,
  PaymentDraft,
  Share,
  Snapshot,
} from "@orbit/protocol";

/** The app no longer asks for a category; the API still stores one, so every new expense gets this value. */
export const DEFAULT_CATEGORY: Category = "other";
