import { randomInt, randomUUID } from "node:crypto";
import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminSetUserPasswordCommand,
  AdminUserGlobalSignOutCommand,
  CognitoIdentityProviderClient,
  UsernameExistsException,
} from "@aws-sdk/client-cognito-identity-provider";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import type { ZodType } from "zod";
import type {
  NewUserResponse,
  PasswordResponse,
  PhotoUploadResponse,
  ReceiptUploadResponse,
  StateResponse,
} from "@orbit/protocol";
import {
  commentInput,
  basketInput,
  basketProblem,
  disputeInput,
  expenseInput,
  expenseProblem,
  memberPatch,
  newUserInput,
  normalizeExpense,
  normalizePayment,
  paymentInput,
  visibleTo,
  paymentProblem,
  paymentRemoval,
  resubmitInput,
  type Basket,
  type Comment,
  type Expense,
  type LogEntry,
  type Member,
  type Payment,
} from "./model.js";
import { betProblem, betsInput, Casino, grantInput, RaceGame, raceBetsInput, readyInput, type Tick } from "./casino.js";
import {
  BlackjackGame,
  bjActionInput,
  bjBetInput,
  RocketGame,
  rocketBetInput,
  WheelGame,
  wheelSpinInput,
} from "./games.js";
import { GAMES, Presence } from "./presence.js";
import { Realtime } from "./realtime.js";
import { Store } from "./store.js";
import { callerGroups } from "./journal/claims.js";
import { isJournalRequest, journalHandler } from "./journal/index.js";
import { temporaryPassword } from "./passwords.js";
import { CognitoJwtVerifier } from "aws-jwt-verify";

const env = {
  table: process.env.TABLE_NAME ?? "",
  basePath: process.env.API_BASE_PATH ?? "/v1",
  mediaBucket: process.env.MEDIA_BUCKET ?? "",
  userPoolId: process.env.USER_POOL_ID ?? "",
  clientId: process.env.COGNITO_CLIENT_ID ?? "",
  wsEndpoint: process.env.WS_ENDPOINT ?? "",
};

const cognito = new CognitoIdentityProviderClient({});
/** Admin: osoba w grupie Cognito „admins” (claim cognito:groups przychodzi z API Gateway jako tekst). */
function isAdmin(event: Event): boolean {
  return callerGroups(event).includes("admins");
}

const RECEIPT_MAX_BYTES = 8 * 1024 * 1024;

const store = new Store(env.table);
const casino = new Casino(env.table);
const race = new RaceGame(env.table, casino);
const rocket = new RocketGame(env.table, casino);
const blackjack = new BlackjackGame(env.table, casino);
const presence = new Presence(env.table);
const wheel = new WheelGame(env.table);
const realtime = new Realtime(env.table, env.wsEndpoint);
const s3 = new S3Client({});

type Result = APIGatewayProxyStructuredResultV2;
type Event = APIGatewayProxyEventV2WithJWTAuthorizer;

const json = (statusCode: number, body: unknown): Result => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});

const fail = (statusCode: number, error: string) => json(statusCode, { error });

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

function parse<T>(schema: ZodType<T>, body: string | undefined): T {
  let raw: unknown;
  try {
    raw = body ? JSON.parse(body) : {};
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw new HttpError(400, "invalid_input");
  return result.data;
}

const timestamp = () => new Date().toISOString();

function actorOf(event: Event): string {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== "string" || !sub) throw new HttpError(401, "unauthorized");
  return sub;
}

async function requireMembers(actorId: string): Promise<Set<string>> {
  const ids = await store.memberIds();
  if (!ids.has(actorId)) throw new HttpError(403, "no_profile");
  return ids;
}

/** Skład grupy (albo całej ekipy dla „all”); null, gdy grupy nie ma. */
async function scopeMembers(scope: string): Promise<string[] | null> {
  if (scope === "all") return [...(await store.memberIds())];
  const basket = await store.get<Basket>("BASKET", scope);
  return basket?.memberIds ?? null;
}

/** Kto jest przy stole: połączenia na żywo plus zapasowe meldunki przez HTTP. */
async function presentAt(scope: string, game: string, memberIds: string[]): Promise<string[]> {
  const [live, polled] = await Promise.all([realtime.present(scope, game), presence.list(scope, game, memberIds)]);
  const allowed = new Set(memberIds);
  return [...new Set([...polled, ...live.filter(memberId => allowed.has(memberId))])];
}

async function stepGame(game: string, scope: string, memberIds: string[], present: string[]): Promise<Tick> {
  if (game === "casino") return casino.lobby(scope, present);
  if (game === "race") return race.lobby(scope, memberIds, present);
  if (game === "rocket") return rocket.advance(scope, present);
  if (game === "blackjack") return blackjack.advance(scope, present);
  return { changed: false, wakeAt: null };
}

/** Krok gry, sygnał „changed” do graczy (gdy coś się zmieniło) i budzik serwera na najbliższy termin. */
async function settleGame(game: string, scope: string, memberIds: string[], mutated: boolean): Promise<void> {
  const present = await presentAt(scope, game, memberIds);
  const tick = await stepGame(game, scope, memberIds, present);
  if (mutated || tick.changed) await realtime.broadcast(scope, game);
  await realtime.schedule(scope, game, tick.wakeAt).catch(error => console.error("schedule", error));
}

/** Blackjack zapisuje stół z blokadą wersji: przy kolizji z innym graczem po prostu próbujemy jeszcze raz. */
async function retryBusy(run: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if ((error as { code?: string }).code !== "table_busy" || attempt >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 60 + randomInt(120)));
    }
  }
}

async function log(entry: Omit<LogEntry, "id" | "at">): Promise<void> {
  const at = timestamp();
  await store.put("LOG", { ...entry, id: `${at}_${randomUUID()}`, at });
}

async function presign(key: string): Promise<string> {
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: env.mediaBucket,
      Key: key,
      ContentType: "image/jpeg",
      CacheControl: "public,max-age=31536000,immutable",
    }),
    { expiresIn: 300 },
  );
}

/** Dowód musi należeć do autora i naprawdę leżeć w S3, inaczej wydatek się nie zapisze. */
async function requireReceipt(key: string, actorId: string): Promise<void> {
  if (!key.startsWith(`media/receipts/${actorId}/`)) throw new HttpError(400, "receipt_not_yours");
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: env.mediaBucket, Key: key }));
    if ((head.ContentLength ?? 0) > RECEIPT_MAX_BYTES) throw new HttpError(400, "receipt_too_big");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "receipt_missing");
  }
}

/** Grupa musi istnieć, a wszyscy podani muszą do niej należeć. */
async function requireBasket(basketId: string | null | undefined, memberIds: string[]): Promise<Basket | null> {
  if (!basketId) return null;
  const basket = await store.get<Basket>("BASKET", basketId);
  if (!basket) throw new HttpError(400, "unknown_basket");
  if (memberIds.some(memberId => !basket.memberIds.includes(memberId)))
    throw new HttpError(400, "member_not_in_basket");
  return basket;
}

async function route(event: Event): Promise<Result> {
  const method = event.requestContext.http.method;
  const path = event.rawPath.startsWith(env.basePath) ? event.rawPath.slice(env.basePath.length) : event.rawPath;
  if (method === "GET" && path === "/health") return json(200, { ok: true });

  const actorId = actorOf(event);
  const [collection, id, action] = path.split("/").filter(Boolean);

  if (method === "GET" && path === "/state") {
    const full = await store.snapshot();
    if (!full.members.some(member => member.id === actorId)) return fail(403, "no_profile");
    const admin = isAdmin(event);
    const snapshot = visibleTo(full, actorId, admin);
    return json(200, { ...snapshot, meId: actorId, admin } satisfies StateResponse);
  }

  if (method === "POST" && path === "/receipts") {
    await requireMembers(actorId);
    const receiptKey = `media/receipts/${actorId}/${randomUUID()}.jpg`;
    return json(200, { uploadUrl: await presign(receiptKey), receiptKey } satisfies ReceiptUploadResponse);
  }

  if (collection === "members" && id) {
    if (id !== actorId) return fail(403, "not_your_profile");
    const member = await store.get<Member>("MEMBER", id);
    if (!member) return fail(403, "no_profile");

    if (method === "PATCH" && !action) {
      const input = parse(memberPatch, event.body);
      if (input.photoKey && !input.photoKey.startsWith(`media/${id}/`)) return fail(400, "invalid_photo");
      const next: Member = {
        ...member,
        name: input.name ?? member.name,
        photoKey: input.photoKey === undefined ? member.photoKey : input.photoKey,
      };
      await store.put("MEMBER", next);
      return json(200, next);
    }

    if (method === "POST" && action === "photo") {
      const photoKey = `media/${id}/${randomUUID()}.jpg`;
      return json(200, { uploadUrl: await presign(photoKey), photoKey } satisfies PhotoUploadResponse);
    }
  }

  if (collection === "expenses") {
    // Wydatek dodaje i zmienia tylko ten, kto zapłacił, zawsze z dowodem zakupu.
    if ((method === "POST" && !id) || (method === "PUT" && id && !action)) {
      const input = parse(expenseInput, event.body);
      const ids = await requireMembers(actorId);
      const problem = expenseProblem(input, ids);
      if (problem) return fail(400, problem);
      if (input.payerId !== actorId) return fail(403, "only_payer_adds");
      const basketId = input.basketId ?? null;
      const basket = await requireBasket(basketId, [input.payerId]);
      if (basket) {
        const outside = basketProblem(input, basket);
        if (outside) return fail(400, outside);
      }
      await requireReceipt(input.receiptKey, actorId);

      if (method === "POST") {
        const expense: Expense = {
          ...input,
          basketId,
          id: randomUUID(),
          disputes: [],
          createdBy: actorId,
          createdAt: timestamp(),
          updatedAt: null,
          updatedBy: null,
        };
        await store.put("EXPENSE", expense);
        await log({
          actorId,
          action: "expense.create",
          subjectId: expense.id,
          basketId,
          title: expense.title,
          amountCents: expense.amountCents,
        });
        return json(201, expense);
      }

      const stored = await store.get<Expense>("EXPENSE", id!);
      if (!stored) return fail(404, "not_found");
      const existing = normalizeExpense(stored);
      if (existing.payerId !== actorId) return fail(403, "not_your_expense");
      // Poprawka zdejmuje sprzeciwy: kto dalej się nie zgadza, zgłasza go od nowa.
      const expense: Expense = {
        ...input,
        basketId,
        id: existing.id,
        disputes: [],
        createdBy: existing.createdBy,
        createdAt: existing.createdAt,
        updatedAt: timestamp(),
        updatedBy: actorId,
      };
      await store.put("EXPENSE", expense);
      await log({
        actorId,
        action: "expense.update",
        subjectId: expense.id,
        basketId,
        title: expense.title,
        amountCents: expense.amountCents,
        previousAmountCents: existing.amountCents,
      });
      return json(200, expense);
    }

    if (method === "DELETE" && id && !action) {
      const stored = await store.get<Expense>("EXPENSE", id);
      if (!stored) return fail(404, "not_found");
      if (stored.payerId !== actorId) return fail(403, "not_your_expense");
      await store.remove("EXPENSE", id);
      await log({
        actorId,
        action: "expense.delete",
        subjectId: id,
        basketId: stored.basketId ?? null,
        title: stored.title,
        amountCents: stored.amountCents,
      });
      return json(200, { id });
    }

    // Płacący prosi kwestionujących o przywrócenie (po wyjaśnieniu w komentarzach).
    if (id && action === "restore" && method === "POST") {
      const stored = await store.get<Expense>("EXPENSE", id);
      if (!stored) return fail(404, "not_found");
      const existing = normalizeExpense(stored);
      if (existing.payerId !== actorId) return fail(403, "not_your_expense");
      if (!existing.disputes.length) return fail(409, "no_dispute");
      const next: Expense = { ...existing, restoreRequestedAt: timestamp() };
      await store.put("EXPENSE", next);
      await log({
        actorId,
        action: "expense.restore-request",
        subjectId: id,
        basketId: existing.basketId,
        title: existing.title,
        amountCents: existing.amountCents,
      });
      return json(200, next);
    }

    // Sprzeciw: każdy, kto ma udział w wydatku, może go zakwestionować. Wtedy wydatek przestaje się liczyć.
    if (id && action === "dispute" && (method === "POST" || method === "DELETE")) {
      await requireMembers(actorId);
      const stored = await store.get<Expense>("EXPENSE", id);
      if (!stored) return fail(404, "not_found");
      const existing = normalizeExpense(stored);
      const involved = existing.shares.some(share => share.memberId === actorId && share.amountCents > 0);
      if (!involved || existing.payerId === actorId) return fail(403, "not_involved");
      const others = existing.disputes.filter(dispute => dispute.memberId !== actorId);

      if (method === "POST") {
        const { reason } = parse(disputeInput, event.body);
        const next: Expense = { ...existing, disputes: [...others, { memberId: actorId, reason, at: timestamp() }] };
        await store.put("EXPENSE", next);
        await log({
          actorId,
          action: "expense.dispute",
          subjectId: id,
          basketId: existing.basketId,
          title: existing.title,
          amountCents: existing.amountCents,
          reason,
        });
        return json(200, next);
      }
      if (others.length === existing.disputes.length) return fail(404, "no_dispute");
      const next: Expense = { ...existing, disputes: others };
      await store.put("EXPENSE", next);
      await log({
        actorId,
        action: "expense.undispute",
        subjectId: id,
        basketId: existing.basketId,
        title: existing.title,
        amountCents: existing.amountCents,
      });
      return json(200, next);
    }
  }

  // Plan wyjazdu grupy: widzą go tylko jej członkowie (jest w nim m.in. adres noclegu)
  if (collection === "trip" && id && method === "GET" && !action) {
    await requireMembers(actorId);
    const basket = await store.get<Basket>("BASKET", id);
    if (!basket?.memberIds.includes(actorId)) return fail(404, "not_found");
    const trip = await store.get<{ id: string; content: unknown }>("TRIP", id);
    return trip ? json(200, trip.content) : fail(404, "no_trip");
  }

  // Dyskusja pod wydatkiem albo spłatą: pisać może każdy, kto widzi daną rzecz (ta sama grupa).
  if (collection === "comments" && method === "POST" && !id) {
    await requireMembers(actorId);
    const input = parse(commentInput, event.body);
    const subject =
      input.subjectKind === "expense"
        ? await store.get<Expense>("EXPENSE", input.subjectId)
        : await store.get<Payment>("PAYMENT", input.subjectId);
    if (!subject) return fail(404, "not_found");
    const basketId = subject.basketId ?? null;
    if (basketId) {
      const basket = await store.get<Basket>("BASKET", basketId);
      if (!basket?.memberIds.includes(actorId)) return fail(404, "not_found");
    }
    const at = timestamp();
    const comment: Comment = {
      ...input,
      id: `${input.subjectId}_${at}_${randomUUID().slice(0, 8)}`,
      basketId,
      authorId: actorId,
      at,
    };
    await store.put("COMMENT", comment);
    return json(201, comment);
  }

  // Grupy (w kodzie „baskets”): zakłada, zmienia i usuwa je tylko admin.
  if (collection === "baskets") {
    if (!isAdmin(event)) return fail(403, "admin_only");
    if ((method === "POST" && !id) || (method === "PUT" && id)) {
      const input = parse(basketInput, event.body);
      const ids = await requireMembers(actorId);
      const memberIds = [...new Set(input.memberIds)];
      if (memberIds.some(memberId => !ids.has(memberId))) return fail(400, "unknown_member");
      if (memberIds.length < 2) return fail(400, "invalid_input");

      if (method === "POST") {
        const basket: Basket = {
          name: input.name,
          memberIds,
          id: randomUUID(),
          createdBy: actorId,
          createdAt: timestamp(),
        };
        await store.put("BASKET", basket);
        await log({ actorId, action: "basket.create", subjectId: basket.id, basketId: basket.id, title: basket.name });
        return json(201, basket);
      }

      const existing = await store.get<Basket>("BASKET", id!);
      if (!existing) return fail(404, "not_found");
      const removed = existing.memberIds.filter(memberId => !memberIds.includes(memberId));
      if (removed.length) {
        const { expenses, payments } = await store.snapshot();
        const stuck =
          expenses.some(
            expense =>
              expense.basketId === existing.id &&
              (removed.includes(expense.payerId) || expense.shares.some(share => removed.includes(share.memberId))),
          ) ||
          payments.some(
            payment =>
              payment.basketId === existing.id && (removed.includes(payment.fromId) || removed.includes(payment.toId)),
          );
        if (stuck) return fail(409, "member_has_expenses");
      }
      const basket: Basket = { ...existing, name: input.name, memberIds };
      await store.put("BASKET", basket);
      await log({ actorId, action: "basket.update", subjectId: basket.id, basketId: basket.id, title: basket.name });
      return json(200, basket);
    }

    if (method === "DELETE" && id) {
      const existing = await store.get<Basket>("BASKET", id);
      if (!existing) return fail(404, "not_found");
      const { expenses, payments } = await store.snapshot();
      if (expenses.some(expense => expense.basketId === id) || payments.some(payment => payment.basketId === id))
        return fail(409, "basket_not_empty");
      await store.remove("BASKET", id);
      await log({ actorId, action: "basket.delete", subjectId: id, basketId: id, title: existing.name });
      return json(200, { id });
    }
  }

  // Konta: admin zakłada osoby i resetuje im hasła prosto z apki. Hasło jest startowe (Cognito wymusza zmianę przy
  // pierwszym logowaniu) i wraca tylko w tej odpowiedzi; reset wylogowuje osobę i zostawia wpis w dzienniku ekipy.
  if (collection === "admin" && id === "users") {
    if (!isAdmin(event)) return fail(403, "admin_only");
    const [, , , userId, userAction] = path.split("/");

    if (method === "POST" && !userId) {
      const input = parse(newUserInput, event.body);
      const password = temporaryPassword();
      let sub: string | undefined;
      try {
        const created = await cognito.send(
          new AdminCreateUserCommand({
            UserPoolId: env.userPoolId,
            Username: input.login,
            TemporaryPassword: password,
            MessageAction: "SUPPRESS",
          }),
        );
        sub = created.User?.Attributes?.find(attribute => attribute.Name === "sub")?.Value;
        if (!sub) throw new Error("no sub");
        const member: Member = {
          id: sub,
          login: input.login,
          name: input.name,
          photoKey: null,
          createdAt: timestamp(),
        };
        await store.put("MEMBER", member);
        return json(201, { member, password } satisfies NewUserResponse);
      } catch (error) {
        if (error instanceof UsernameExistsException) return fail(409, "login_taken");
        if (sub)
          await cognito
            .send(new AdminDeleteUserCommand({ UserPoolId: env.userPoolId, Username: input.login }))
            .catch(() => {});
        throw error;
      }
    }

    if (method === "POST" && userId && userAction === "password") {
      const member = await store.get<Member>("MEMBER", userId);
      if (!member?.login) return fail(404, "not_found");
      const password = temporaryPassword();
      await cognito.send(
        new AdminSetUserPasswordCommand({
          UserPoolId: env.userPoolId,
          Username: member.login,
          Password: password,
          Permanent: false,
        }),
      );
      await cognito.send(new AdminUserGlobalSignOutCommand({ UserPoolId: env.userPoolId, Username: member.login }));
      await log({ actorId, action: "member.password-reset", subjectId: member.id, basketId: null, title: member.name });
      return json(200, { password } satisfies PasswordResponse);
    }
  }

  // Gry grupy. Zasady startu są wspólne (lobby.ts); po każdej zmianie gracze dostają sygnał na żywo (realtime.ts).
  // obecność przy stole bez połączenia na żywo: wyjście z gry
  if (collection === "presence" && id && action && GAMES.has(action) && method === "DELETE") {
    await presence.leave(id, action, actorId);
    const memberIds = await scopeMembers(id);
    if (memberIds?.includes(actorId)) await settleGame(action, id, memberIds, true);
    return json(200, { ok: true });
  }

  if (collection && GAMES.has(collection) && id) {
    // lekko: bez czytania całej bazy, bo stół odświeża się często
    const memberIds = await scopeMembers(id);
    if (!memberIds || !memberIds.includes(actorId)) return fail(404, "not_found");
    // meldunek przez HTTP to zapas na wypadek braku połączenia na żywo
    if (method === "GET" && event.rawQueryString?.includes("here=1")) await presence.touch(id, collection, actorId);
    const game = collection;
    /** Zmiana stołu: krok gry (może wystartować rundę), sygnał do graczy, budzik serwera. Potem świeży stan. */
    const changed = async () => {
      await settleGame(game, id, memberIds, true);
    };
    const respond = async <T extends object>(body: T) =>
      json(200, { ...body, present: await presentAt(id, game, memberIds) });
    try {
      if (game === "wheel") {
        if (method === "GET" && !action) return respond({ now: Date.now(), spins: await wheel.recent(id) });
        if (method === "POST" && action === "spin") {
          const input = parse(wheelSpinInput, event.body);
          const participants = [...new Set(input.participants)];
          if (participants.length < 2 || participants.some(memberId => !memberIds.includes(memberId)))
            return fail(400, "invalid_input");
          const winner = wheel.draw(participants);
          let expense: Expense | null = null;
          if (input.bill) {
            // przegrany płaci: wydatek opłacony przez kręcącego, cała kwota na wylosowaną osobę, z paragonem
            await requireReceipt(input.bill.receiptKey, actorId);
            expense = {
              id: randomUUID(),
              title: input.bill.title,
              amountCents: input.bill.amountCents,
              payerId: actorId,
              date: timestamp().slice(0, 10),
              category: input.bill.category,
              splitMode: "exact",
              shares: [{ memberId: winner, amountCents: input.bill.amountCents }],
              receiptKey: input.bill.receiptKey,
              basketId: id === "all" ? null : id,
              disputes: [],
              createdBy: actorId,
              createdAt: timestamp(),
              updatedAt: null,
              updatedBy: null,
            };
            await store.put("EXPENSE", expense);
            await log({
              actorId,
              action: "expense.create",
              subjectId: expense.id,
              basketId: expense.basketId,
              title: expense.title,
              amountCents: expense.amountCents,
            });
          }
          const spin = await wheel.spin(id, actorId, input.question, participants, expense, winner);
          await log({
            actorId,
            action: "wheel.spin",
            subjectId: spin.id,
            basketId: id === "all" ? null : id,
            title: input.question,
            toId: winner,
            amountCents: expense?.amountCents,
          });
          await changed();
          return respond({ now: Date.now(), spins: await wheel.recent(id) });
        }
        return fail(404, "no_route");
      }

      // odczyt: najpierw krok gry (terminy mogły minąć), potem stan
      if (method === "GET" && !action) await settleGame(game, id, memberIds, false);
      else if (game === "rocket") {
        if (method === "PUT" && action === "bet") {
          const { amount, auto } = parse(rocketBetInput, event.body);
          await retryBusy(() => rocket.bet(id, actorId, amount, auto ?? null));
        } else if (method === "POST" && action === "ready")
          await rocket.ready(id, actorId, parse(readyInput, event.body).ready);
        else if (method === "POST" && action === "cashout") await rocket.cashout(id, actorId);
        else return fail(404, "no_route");
        await changed();
      } else if (game === "blackjack") {
        if (method === "PUT" && action === "bet") {
          const { amount } = parse(bjBetInput, event.body);
          await retryBusy(() => blackjack.bet(id, actorId, amount));
        } else if (method === "POST" && action === "ready") {
          const { ready } = parse(readyInput, event.body);
          await retryBusy(() => blackjack.ready(id, actorId, ready));
        } else if (method === "POST" && action === "action") {
          const { action: move } = parse(bjActionInput, event.body);
          await retryBusy(() => blackjack.act(id, actorId, move));
        } else return fail(404, "no_route");
        await changed();
      } else if (game === "race") {
        if (method === "PUT" && action === "bets") {
          const { bets } = parse(raceBetsInput, event.body);
          await retryBusy(() =>
            race.setBets(
              id,
              actorId,
              bets.map(bet => ({ ...bet, kind: bet.kind ?? "win" })),
              memberIds,
            ),
          );
        } else if (method === "POST" && action === "ready")
          await race.ready(id, actorId, parse(readyInput, event.body).ready);
        else return fail(404, "no_route");
        await changed();
      } else {
        if (method === "PUT" && action === "bets") {
          const { bets } = parse(betsInput, event.body);
          if (bets.some(bet => betProblem(bet))) return fail(400, "invalid_bet");
          await retryBusy(() => casino.placeBets(id, actorId, bets));
        } else if (method === "POST" && action === "ready")
          await casino.setReady(id, actorId, parse(readyInput, event.body).ready);
        // tylko admin przydziela żetony (także na minus, do korekty); każdy przydział trafia do dziennika grupy
        else if (method === "POST" && action === "grant") {
          if (!isAdmin(event)) return fail(403, "admin_only");
          const { memberId, amount } = parse(grantInput, event.body);
          if (!memberIds.includes(memberId)) return fail(400, "unknown_member");
          await casino.grant(id, memberId, amount);
          await log({
            actorId,
            action: "chips.grant",
            subjectId: memberId,
            basketId: id === "all" ? null : id,
            toId: memberId,
            amountCents: amount,
          });
          // żetony są wspólne dla wszystkich gier grupy
          for (const other of ["casino", "race", "rocket", "blackjack"]) await realtime.broadcast(id, other);
        } else return fail(404, "no_route");
        await changed();
      }

      if (game === "rocket") return respond(await rocket.state(id, memberIds, actorId));
      if (game === "blackjack") return respond(await blackjack.state(id, memberIds, actorId));
      if (game === "race") return respond(await race.state(id, memberIds, actorId));
      return respond({ ...(await casino.table_(id, memberIds, actorId)), admin: isAdmin(event) });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "not_enough_chips" || code === "no_bets") return fail(409, code);
      if (code === "invalid_bet" || code === "cannot_double" || code === "cannot_split") return fail(400, code);
      if (
        [
          "round_running",
          "not_flying",
          "too_late",
          "already_out",
          "table_busy",
          "table_full",
          "not_your_turn",
        ].includes(code ?? "")
      )
        return fail(409, code!);
      if ((error as { name?: string }).name === "ConditionalCheckFailedException") return fail(409, "already_spinning");
      throw error;
    }
  }

  if (collection === "payments") {
    // Spłata wpisana przez odbiorcę jest od razu potwierdzona. Wpisana przez dłużnika czeka na odbiorcę.
    if (method === "POST" && !id) {
      const input = parse(paymentInput, event.body);
      const ids = await requireMembers(actorId);
      const problem = paymentProblem(input, ids);
      if (problem) return fail(400, problem);
      if (input.fromId !== actorId && input.toId !== actorId) return fail(403, "not_your_payment");
      const basketId = input.basketId ?? null;
      await requireBasket(basketId, [input.fromId, input.toId]);
      if (input.proofKey) await requireReceipt(input.proofKey, actorId);
      const now = timestamp();
      const confirmed = input.toId === actorId;
      const payment: Payment = {
        ...input,
        basketId,
        proofKey: input.proofKey ?? null,
        id: randomUUID(),
        status: confirmed ? "confirmed" : "pending",
        confirmedAt: confirmed ? now : null,
        createdBy: actorId,
        createdAt: now,
      };
      await store.put("PAYMENT", payment);
      await log({
        actorId,
        action: "payment.create",
        subjectId: payment.id,
        basketId,
        amountCents: payment.amountCents,
        fromId: payment.fromId,
        toId: payment.toId,
      });
      if (confirmed) {
        await log({
          actorId,
          action: "payment.confirm",
          subjectId: payment.id,
          basketId,
          amountCents: payment.amountCents,
          fromId: payment.fromId,
          toId: payment.toId,
        });
      }
      return json(201, payment);
    }

    // dłużnik wysyła odrzuconą spłatę jeszcze raz (np. z dopisanym potwierdzeniem przelewu)
    if (method === "POST" && id && action === "resubmit") {
      const body = parse(resubmitInput, event.body);
      const stored = await store.get<Payment>("PAYMENT", id);
      if (!stored) return fail(404, "not_found");
      const existing = normalizePayment(stored);
      if (existing.fromId !== actorId) return fail(403, "not_your_payment");
      if (existing.status !== "rejected") return fail(409, "not_rejected");
      if (body.proofKey) await requireReceipt(body.proofKey, actorId);
      const payment: Payment = {
        ...existing,
        status: "pending",
        rejectedAt: null,
        proofKey: body.proofKey ?? existing.proofKey,
      };
      await store.put("PAYMENT", payment);
      await log({
        actorId,
        action: "payment.resubmit",
        subjectId: id,
        basketId: payment.basketId,
        amountCents: payment.amountCents,
        fromId: payment.fromId,
        toId: payment.toId,
      });
      return json(200, payment);
    }

    if (method === "POST" && id && action === "confirm") {
      const stored = await store.get<Payment>("PAYMENT", id);
      if (!stored) return fail(404, "not_found");
      const existing = normalizePayment(stored);
      if (existing.toId !== actorId) return fail(403, "only_recipient_confirms");
      if (existing.status === "confirmed") return fail(409, "already_confirmed");
      // także z odrzuconej: „jednak dotarło”
      const payment: Payment = { ...existing, status: "confirmed", confirmedAt: timestamp(), rejectedAt: null };
      await store.put("PAYMENT", payment);
      await log({
        actorId,
        action: "payment.confirm",
        subjectId: id,
        basketId: payment.basketId,
        amountCents: payment.amountCents,
        fromId: payment.fromId,
        toId: payment.toId,
      });
      return json(200, payment);
    }

    if (method === "DELETE" && id && !action) {
      const stored = await store.get<Payment>("PAYMENT", id);
      if (!stored) return fail(404, "not_found");
      const existing = normalizePayment(stored);
      const removal = paymentRemoval(existing, actorId);
      if (!removal) return fail(403, "not_your_payment");
      if (removal === "payment.reject") {
        const rejected: Payment = { ...existing, status: "rejected", rejectedAt: timestamp() };
        await store.put("PAYMENT", rejected);
        await log({
          actorId,
          action: removal,
          subjectId: id,
          basketId: existing.basketId,
          amountCents: existing.amountCents,
          fromId: existing.fromId,
          toId: existing.toId,
        });
        return json(200, rejected);
      }
      await store.remove("PAYMENT", id);
      await log({
        actorId,
        action: removal,
        subjectId: id,
        basketId: existing.basketId,
        amountCents: existing.amountCents,
        fromId: existing.fromId,
        toId: existing.toId,
      });
      return json(200, { id });
    }
  }

  return fail(404, "no_route");
}

type WsEvent = {
  requestContext: { connectionId: string; eventType: "CONNECT" | "DISCONNECT" | "MESSAGE" };
  queryStringParameters?: Record<string, string | undefined>;
  body?: string;
};
type TimerEvent = { timer: { scope: string; game: string; at: number } };

const verifier =
  env.userPoolId && env.clientId
    ? CognitoJwtVerifier.create({ userPoolId: env.userPoolId, tokenUse: "id", clientId: env.clientId })
    : null;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Po wejściu albo wyjściu kogoś z pokoju: krok gry (obecność zmienia poczekalnię) i sygnał do reszty. */
async function roomChanged(room: string): Promise<void> {
  const [scope, game] = room.split("#");
  if (!scope || !game || !GAMES.has(game)) return;
  const memberIds = await scopeMembers(scope);
  if (memberIds) await settleGame(game, scope, memberIds, true);
}

async function websocket(event: WsEvent): Promise<Result> {
  const { connectionId, eventType } = event.requestContext;
  if (eventType === "CONNECT") {
    const token = event.queryStringParameters?.token;
    const claims = token && verifier ? await verifier.verify(token).catch(() => null) : null;
    if (!claims?.sub || !(await store.memberIds()).has(claims.sub)) return { statusCode: 401, body: "unauthorized" };
    await realtime.connect(connectionId, claims.sub);
    return { statusCode: 200, body: "ok" };
  }
  if (eventType === "DISCONNECT") {
    const room = await realtime.leave(connectionId, true);
    if (room) await roomChanged(room);
    return { statusCode: 200, body: "ok" };
  }
  let message: { action?: string; scope?: string; game?: string };
  try {
    message = JSON.parse(event.body ?? "{}");
  } catch {
    return { statusCode: 400, body: "invalid_json" };
  }
  const conn = await realtime.connection(connectionId);
  if (!conn) return { statusCode: 410, body: "gone" };
  if (message.action === "join" && message.scope && message.game && GAMES.has(message.game)) {
    const memberIds = await scopeMembers(message.scope);
    if (!memberIds?.includes(conn.memberId)) {
      await realtime.send(connectionId, { type: "error", error: "not_found" });
      return { statusCode: 200, body: "ok" };
    }
    const left = await realtime.join(conn, message.scope, message.game);
    if (left) await roomChanged(left);
    await realtime.send(connectionId, { type: "joined", scope: message.scope, game: message.game });
    await settleGame(message.game, message.scope, memberIds, true);
  } else if (message.action === "leave") {
    const room = await realtime.leave(connectionId, false);
    if (room) await roomChanged(room);
  } else if (message.action === "ping") {
    // podtrzymanie obecności; przy okazji odświeżamy wpis w pokoju
    const room = conn.room ?? null;
    if (room) {
      const [scope, game] = room.split("#");
      await realtime.join(conn, scope!, game!);
    }
    await realtime.send(connectionId, { type: "pong", at: Date.now() });
  }
  return { statusCode: 200, body: "ok" };
}

/** Budzik serwera: czeka do terminu i robi krok gry. Lambda żyje do 60 s, dalsze terminy przekazuje kolejnemu budzikowi. */
async function timer({ scope, game, at }: TimerEvent["timer"]): Promise<void> {
  if (at - Date.now() > 50_000) {
    await sleep(45_000);
    await realtime.wake(scope, game, at);
    return;
  }
  // rakieta: wynik wybuchu czytamy przed snem, a o czasie od razu wysyłamy go graczom; rozliczenie idzie potem
  const crash = game === "rocket" ? await rocket.pendingCrash(scope, at).catch(() => null) : null;
  const wait = at - Date.now() + 5;
  if (wait > 0) await sleep(wait);
  if (crash) await realtime.broadcast(scope, game, { crash }).catch(() => {});
  const memberIds = await scopeMembers(scope);
  if (memberIds && GAMES.has(game)) await settleGame(game, scope, memberIds, false);
}

export async function handler(event: Event | WsEvent | TimerEvent): Promise<Result | void> {
  if ("timer" in event) return timer(event.timer).catch(error => console.error("timer", error));
  const context = event.requestContext as { connectionId?: string; eventType?: string };
  if (context.connectionId && context.eventType) {
    try {
      return await websocket(event as WsEvent);
    } catch (error) {
      console.error("ws", error);
      return { statusCode: 500, body: "error" };
    }
  }
  if (isJournalRequest(event as Event, env.basePath)) return journalHandler(event as Event);
  try {
    return await route(event as Event);
  } catch (error) {
    if (error instanceof HttpError) return fail(error.status, error.code);
    console.error(error);
    return fail(500, "internal_error");
  }
}
