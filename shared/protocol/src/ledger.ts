export type Category = "food" | "drinks" | "transport" | "stay" | "tickets" | "shopping" | "other";

export type Member = {
  id: string;
  login?: string;
  name: string;
  photoKey: string | null;
  createdAt: string;
};

export type Share = { memberId: string; amountCents: number };

export type Dispute = { memberId: string; reason: string; at: string };

export type Expense = {
  id: string;
  title: string;
  amountCents: number;
  payerId: string;
  date: string;
  category: Category;
  splitMode: "equal" | "exact";
  shares: Share[];
  /** null tylko w wydatkach sprzed wprowadzenia dowodów */
  receiptKey: string | null;
  disputes: Dispute[];
  /** płacący poprosił kwestionujących o przywrócenie */
  restoreRequestedAt?: string | null;
  /** null: cała ekipa */
  basketId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string | null;
  updatedBy: string | null;
};

/** pending: czeka na odbiorcę; rejected: odbiorca napisał „nie dotarło”; obie nie zmieniają sald */
export type PaymentStatus = "pending" | "confirmed" | "rejected";

export type Payment = {
  id: string;
  fromId: string;
  toId: string;
  amountCents: number;
  date: string;
  proofKey: string | null;
  /** grupa, w której spłata zmniejsza dług; null: cała ekipa */
  basketId: string | null;
  status: PaymentStatus;
  confirmedAt: string | null;
  rejectedAt?: string | null;
  createdBy: string;
  createdAt: string;
};

export type LogAction =
  | "expense.create"
  | "expense.update"
  | "expense.delete"
  | "expense.dispute"
  | "expense.undispute"
  | "payment.create"
  | "payment.confirm"
  | "payment.reject"
  | "payment.cancel"
  | "payment.withdraw"
  | "payment.resubmit"
  | "expense.restore-request"
  | "wheel.spin"
  | "chips.grant"
  | "basket.create"
  | "basket.update"
  | "basket.delete"
  | "member.password-reset";

/** Wpis dziennika: tylko dopisywany, nigdy zmieniany ani usuwany przez API. */
export type LogEntry = {
  id: string;
  at: string;
  /** grupa, której dotyczy wpis; widzą go tylko jej członkowie */
  basketId?: string | null;
  actorId: string;
  action: LogAction;
  subjectId: string;
  title?: string;
  amountCents?: number;
  previousAmountCents?: number;
  fromId?: string;
  toId?: string;
  reason?: string;
};

/** Grupa (w kodzie i w bazie `basket`): osobne rozliczenie z własnym składem. */
export type Basket = { id: string; name: string; memberIds: string[]; createdBy: string; createdAt: string };

export type CommentSubject = "expense" | "payment";

/** Komentarz pod wydatkiem albo spłatą; widzą go ci sami, co sam wydatek (grupa). */
export type Comment = {
  id: string;
  subjectKind: CommentSubject;
  subjectId: string;
  basketId: string | null;
  authorId: string;
  text: string;
  at: string;
};

export type Snapshot = {
  members: Member[];
  expenses: Expense[];
  payments: Payment[];
  log: LogEntry[];
  baskets: Basket[];
  comments: Comment[];
};

export type StateResponse = Snapshot & { meId: string; admin?: boolean };

export type ExpenseDraft = Omit<
  Expense,
  "id" | "createdBy" | "createdAt" | "updatedAt" | "updatedBy" | "disputes" | "receiptKey"
> & {
  receiptKey: string;
};

export type BasketDraft = { name: string; memberIds: string[] };

export type PaymentDraft = {
  fromId: string;
  toId: string;
  amountCents: number;
  date: string;
  proofKey?: string | null;
  basketId: string | null;
};

export type MemberPatch = { name?: string; photoKey?: string | null };

export type CommentDraft = { subjectKind: CommentSubject; subjectId: string; text: string };

export type DisputeDraft = { reason: string };

export type ResubmitDraft = { proofKey: string | null };

export type NewUserDraft = { login: string; name: string };

export type NewUserResponse = { member: Member; password: string };

export type PasswordResponse = { password: string };

export type ReceiptUploadResponse = { uploadUrl: string; receiptKey: string };

export type PhotoUploadResponse = { uploadUrl: string; photoKey: string };

export type DeletedResponse = { id: string };
