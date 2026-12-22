import type { Category } from "@orbit/protocol";
import type { IconName } from "./design/Icon";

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

export const CATEGORIES: { id: Category; label: string; icon: IconName }[] = [
  { id: "food", label: "Jedzenie", icon: "food" },
  { id: "drinks", label: "Picie", icon: "drink" },
  { id: "transport", label: "Dojazd", icon: "car" },
  { id: "stay", label: "Nocleg", icon: "bed" },
  { id: "tickets", label: "Bilety", icon: "ticket" },
  { id: "shopping", label: "Zakupy", icon: "cart" },
  { id: "other", label: "Inne", icon: "receipt" },
];

export const categoryOf = (id: Category) => CATEGORIES.find(category => category.id === id) ?? CATEGORIES[6]!;
