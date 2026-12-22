import { AuthError, validSession } from "./auth";
import type {
  Basket,
  BasketDraft,
  BlackjackAction,
  BlackjackState,
  CasinoBet,
  CasinoTable,
  Comment,
  CommentSubject,
  DeletedResponse,
  Expense,
  ExpenseDraft,
  Member,
  MemberPatch,
  NewUserResponse,
  PasswordResponse,
  Payment,
  PaymentDraft,
  PhotoUploadResponse,
  RaceBet,
  RaceState,
  ReceiptUploadResponse,
  RocketState,
  StateResponse,
  Trip,
  WheelBill,
  WheelState,
} from "@orbit/protocol";

export type {
  BjHand,
  BjResultHand,
  BlackjackState,
  CasinoBet,
  CasinoTable,
  RaceBet,
  RaceState,
  RocketState,
  Trip,
  TripItem,
  WheelSpin,
  WheelState,
} from "@orbit/protocol";

const BASE = "/v1";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code);
  }
}

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler;
};

async function send(method: string, path: string, body: unknown, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  try {
    return await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "offline");
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response = await send(method, path, body, (await validSession())?.idToken ?? null);
  if (response.status === 401) {
    const refreshed = await validSession(true);
    if (refreshed) response = await send(method, path, body, refreshed.idToken);
  }
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (response.status === 401) {
    onUnauthorized();
    throw new ApiError(401, "unauthorized");
  }
  if (!response.ok) throw new ApiError(response.status, payload.error ?? "unknown");
  return payload as T;
}

const hereQuery = (here?: boolean) => (here ? "?here=1" : "");

export const api = {
  trip: (basketId: string) => request<Trip>("GET", `/trip/${basketId}`),
  wheel: (scope: string, here?: boolean) => request<WheelState>("GET", `/wheel/${scope}${hereQuery(here)}`),
  wheelSpin: (
    scope: string,
    question: string,
    participants: string[],
    bill: WheelBill | null,
  ) => request<WheelState>("POST", `/wheel/${scope}/spin`, { question, participants, bill }),
  rocket: (scope: string, here?: boolean) => request<RocketState>("GET", `/rocket/${scope}${hereQuery(here)}`),
  rocketBet: (scope: string, amount: number, auto: number | null) => request<RocketState>("PUT", `/rocket/${scope}/bet`, { amount, auto }),
  rocketReady: (scope: string, ready: boolean) => request<RocketState>("POST", `/rocket/${scope}/ready`, { ready }),
  rocketCashout: (scope: string) => request<RocketState>("POST", `/rocket/${scope}/cashout`, {}),
  blackjack: (scope: string, here?: boolean) => request<BlackjackState>("GET", `/blackjack/${scope}${hereQuery(here)}`),
  bjBet: (scope: string, amount: number) => request<BlackjackState>("PUT", `/blackjack/${scope}/bet`, { amount }),
  bjReady: (scope: string, ready: boolean) => request<BlackjackState>("POST", `/blackjack/${scope}/ready`, { ready }),
  bjAction: (scope: string, action: BlackjackAction) => request<BlackjackState>("POST", `/blackjack/${scope}/action`, { action }),
  leaveTable: (scope: string, game: string) => request<{ ok: boolean }>("DELETE", `/presence/${scope}/${game}`),
  race: (scope: string, here?: boolean) => request<RaceState>("GET", `/race/${scope}${hereQuery(here)}`),
  raceBets: (scope: string, bets: RaceBet[]) => request<RaceState>("PUT", `/race/${scope}/bets`, { bets }),
  raceReady: (scope: string, ready: boolean) => request<RaceState>("POST", `/race/${scope}/ready`, { ready }),
  casino: (scope: string, here?: boolean) => request<CasinoTable>("GET", `/casino/${scope}${hereQuery(here)}`),
  placeBets: (scope: string, bets: CasinoBet[]) => request<CasinoTable>("PUT", `/casino/${scope}/bets`, { bets }),
  ready: (scope: string, ready: boolean) => request<CasinoTable>("POST", `/casino/${scope}/ready`, { ready }),
  grantChips: (scope: string, memberId: string, amount: number) => request<CasinoTable>("POST", `/casino/${scope}/grant`, { memberId, amount }),
  state: () => request<StateResponse>("GET", "/state"),
  createUser: (login: string, name: string) => request<NewUserResponse>("POST", "/admin/users", { login, name }),
  resetPassword: (id: string) => request<PasswordResponse>("POST", `/admin/users/${id}/password`, {}),
  updateMember: (id: string, patch: MemberPatch) =>
    request<Member>("PATCH", `/members/${id}`, patch),
  photoUpload: (id: string) => request<PhotoUploadResponse>("POST", `/members/${id}/photo`, {}),
  createExpense: (draft: ExpenseDraft) => request<Expense>("POST", "/expenses", draft),
  updateExpense: (id: string, draft: ExpenseDraft) => request<Expense>("PUT", `/expenses/${id}`, draft),
  deleteExpense: (id: string) => request<DeletedResponse>("DELETE", `/expenses/${id}`),
  createPayment: (draft: PaymentDraft) => request<Payment>("POST", "/payments", draft),
  deletePayment: (id: string) => request<DeletedResponse>("DELETE", `/payments/${id}`),
  /** odbiorca: „nie dotarło”; spłata zostaje jako odrzucona */
  rejectPayment: (id: string) => request<Payment>("DELETE", `/payments/${id}`),
  resubmitPayment: (id: string, proofKey: string | null) => request<Payment>("POST", `/payments/${id}/resubmit`, { proofKey }),
  requestRestore: (id: string) => request<Expense>("POST", `/expenses/${id}/restore`, {}),
  addComment: (subjectKind: CommentSubject, subjectId: string, text: string) => request<Comment>("POST", "/comments", { subjectKind, subjectId, text }),
  confirmPayment: (id: string) => request<Payment>("POST", `/payments/${id}/confirm`, {}),
  receiptUpload: () => request<ReceiptUploadResponse>("POST", "/receipts", {}),
  disputeExpense: (id: string, reason: string) => request<Expense>("POST", `/expenses/${id}/dispute`, { reason }),
  undisputeExpense: (id: string) => request<Expense>("DELETE", `/expenses/${id}/dispute`),
  createBasket: (draft: BasketDraft) => request<Basket>("POST", "/baskets", draft),
  updateBasket: (id: string, draft: BasketDraft) => request<Basket>("PUT", `/baskets/${id}`, draft),
  deleteBasket: (id: string) => request<DeletedResponse>("DELETE", `/baskets/${id}`),
};

export async function uploadPhoto(uploadUrl: string, blob: Blob): Promise<void> {
  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "content-type": "image/jpeg", "cache-control": "public,max-age=31536000,immutable" },
      body: blob,
    });
  } catch {
    throw new ApiError(0, "upload_failed");
  }
  if (!response.ok) throw new ApiError(response.status, "upload_failed");
}

export function errorMessage(error: unknown): string {
  if (error instanceof AuthError) return error.message;
  const code = error instanceof ApiError ? error.code : "unknown";
  const messages: Record<string, string> = {
    offline: "Brak połączenia. Sprawdź internet i spróbuj jeszcze raz.",
    shares_do_not_add_up: "Części nie sumują się do kwoty.",
    upload_failed: "Nie udało się wgrać zdjęcia. Spróbuj innego.",
    invalid_input: "Coś jest nie tak z danymi. Sprawdź pola.",
    not_your_expense: "Ten wydatek może zmienić tylko osoba, która za niego zapłaciła.",
    not_your_payment: "Tej spłaty nie możesz zmienić.",
    only_payer_adds: "Wydatek dodaje osoba, która zapłaciła.",
    receipt_missing: "Dodaj zdjęcie paragonu albo potwierdzenia zakupu.",
    receipt_not_yours: "Ten dowód zakupu nie jest twój. Wgraj własny.",
    receipt_too_big: "Zdjęcie dowodu jest za duże. Spróbuj innego.",
    only_recipient_confirms: "Spłatę potwierdza osoba, która dostała pieniądze.",
    already_confirmed: "Ta spłata jest już potwierdzona.",
    not_involved: "Kwestionować może tylko ktoś, kto ma udział w tym wydatku.",
    no_dispute: "Nie ma tu sprzeciwu.",
    not_rejected: "Ta spłata nie jest odrzucona.",
    no_trip: "Ta grupa nie ma jeszcze planu wyjazdu.",
    unknown_basket: "Ta grupa już nie istnieje.",
    payer_not_in_basket: "Płacący musi należeć do grupy.",
    member_not_in_basket: "W tej grupie mogą być tylko jej członkowie.",
    member_has_expenses: "Nie usuniesz osoby, która ma wydatki albo spłaty w tej grupie.",
    basket_not_empty: "Usunąć można tylko pustą grupę.",
    admin_only: "To może zrobić tylko admin.",
    login_taken: "Taki login już istnieje.",
    not_enough_chips: "Masz za mało żetonów na takie zakłady.",
    already_spinning: "Koło już się kręci.",
    no_bets: "Najpierw postaw zakład.",
    invalid_bet: "Ten zakład jest niepoprawny.",
    round_running: "Runda już trwa. Poczekaj na następną.",
    not_flying: "Rakieta jeszcze nie wystartowała.",
    too_late: "Za późno, rakieta już wybuchła!",
    already_out: "Jesteś już poza rakietą.",
    table_busy: "Ktoś właśnie wykonał ruch. Spróbuj jeszcze raz.",
    table_full: "Przy stole nie ma już miejsca.",
    not_your_turn: "Teraz nie twój ruch.",
    cannot_double: "Podwoić można tylko na dwóch pierwszych kartach.",
    cannot_split: "Rozdzielić można tylko parę o tej samej wartości, raz.",
    not_your_profile: "Możesz edytować tylko swój profil.",
  };
  return messages[code] ?? "Coś poszło nie tak. Spróbuj jeszcze raz.";
}
