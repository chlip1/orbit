import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { swapStake, type Casino, type Tick } from "./casino.js";
import { decide } from "./lobby.js";

/**
 * Rakieta (crash) i Blackjack. Żetony wspólne z resztą gier grupy, losuje i rozlicza serwer.
 */

const PK = "GROUP#main";
const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

const gameError = (code: string) => Object.assign(new Error(code), { code });

/* ═════════════════════════ RAKIETA ═════════════════════════ */

/** Tempo wzrostu: mnożnik = e^(K·t), czyli ×2 po ~4,6 s, ×10 po ~15 s. */
export const ROCKET_K = 0.15;
const COUNTDOWN_MS = 3500;
const MAX_CRASH = 1000;

export const rocketBetInput = z.object({
  amount: z.number().int().min(0).max(100_000),
  auto: z.number().min(1.01).max(1000).nullable().optional(),
});

/**
 * Punkt wybuchu: M = 1/(1−U), więc P(M ≥ x) = 1/x i każda strategia ma oczekiwaną wartość równą stawce.
 * Zwracamy też ziarno i skrót (commit-reveal): skrót widać przed startem, ziarno po wybuchu.
 */
export function drawCrash(): { crash: number; seed: string; hash: string } {
  const seed = randomBytes(16).toString("hex");
  const u = randomInt(0, 2 ** 32) / 2 ** 32;
  const crash = Math.min(MAX_CRASH, Math.max(1, Math.floor(100 / (1 - u)) / 100));
  const hash = createHash("sha256")
    .update(`${seed}:${crash.toFixed(2)}`)
    .digest("hex");
  return { crash, seed, hash };
}

export const multiplierAt = (ms: number) => Math.floor(100 * Math.exp((ROCKET_K * Math.max(0, ms)) / 1000)) / 100;
export const crashTimeMs = (crash: number) => (Math.log(crash) / ROCKET_K) * 1000;

type RocketTable = {
  phase: "betting" | "flying";
  roundId: string;
  launchAt?: number;
  startAt?: number;
  crashAt?: number;
  crash?: number;
  seed?: string;
  hash?: string;
  history: { crash: number; at: string; seed: string; hash: string }[];
};

type RocketBet = {
  SK: string;
  memberId: string;
  amount: number;
  auto: number | null;
  ready: boolean;
  cashout: number | null;
  returned: number | null;
};

const rocketKey = (scope: string) => ({ PK, SK: `ROCKET#${scope}` });
const rocketBetKey = (scope: string, round: string, memberId: string) => ({
  PK,
  SK: `RKBET#${scope}#${round}#${memberId}`,
});

export class RocketGame {
  constructor(
    private readonly table: string,
    private readonly casino: Casino,
  ) {}

  private async load(scope: string): Promise<RocketTable> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: rocketKey(scope) }));
    if (found.Item) return found.Item as unknown as RocketTable;
    const fresh: RocketTable = { phase: "betting", roundId: randomUUID(), history: [] };
    await client
      .send(
        new PutCommand({
          TableName: this.table,
          Item: { ...rocketKey(scope), kind: "ROCKET", ...fresh },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      )
      .catch(() => {});
    const again = await client.send(new GetCommand({ TableName: this.table, Key: rocketKey(scope) }));
    return again.Item as unknown as RocketTable;
  }

  private async bets(scope: string, roundId: string): Promise<RocketBet[]> {
    const page = await client.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": PK, ":sk": `RKBET#${scope}#${roundId}#` },
      }),
    );
    return (page.Items ?? []) as RocketBet[];
  }

  /** Lot, który wybuchnie dokładnie o „at”: budzik ogłasza wynik w tej samej chwili, zanim serwer rozliczy zakłady. */
  async pendingCrash(scope: string, at: number): Promise<{ roundId: string; crash: number } | null> {
    const table = await this.load(scope);
    return table.phase === "flying" && table.crashAt === at ? { roundId: table.roundId, crash: table.crash! } : null;
  }

  /** Po wybuchu: auto-wysiadki i przegrane, zapis rundy, nowa runda. Zrobi to pierwsze zapytanie po czasie wybuchu. */
  private async settleIfCrashed(scope: string, table: RocketTable): Promise<RocketTable> {
    if (table.phase !== "flying" || Date.now() < (table.crashAt ?? 0)) return table;
    const nextRound = randomUUID();
    const entry = { crash: table.crash!, at: new Date().toISOString(), seed: table.seed!, hash: table.hash! };
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: rocketKey(scope),
          UpdateExpression:
            "SET phase = :betting, roundId = :next, history = :history REMOVE startAt, crashAt, crash, seed, #hash",
          ConditionExpression: "roundId = :current AND phase = :flying",
          ExpressionAttributeNames: { "#hash": "hash" },
          ExpressionAttributeValues: {
            ":betting": "betting",
            ":next": nextRound,
            ":current": table.roundId,
            ":flying": "flying",
            ":history": [entry, ...table.history].slice(0, 20),
          },
        }),
      );
    } catch {
      return this.load(scope);
    }
    const bets = await this.bets(scope, table.roundId);
    const results = [];
    for (const bet of bets) {
      let returned = bet.returned ?? 0;
      let cashout = bet.cashout;
      if (cashout === null || cashout === undefined) {
        if (bet.auto && bet.auto <= table.crash!) {
          cashout = bet.auto;
          returned = Math.floor(bet.amount * bet.auto);
        } else {
          returned = 0;
        }
        await this.casino.settle(scope, bet.memberId, bet.amount, returned);
      }
      results.push({ memberId: bet.memberId, amount: bet.amount, cashout: cashout ?? null, returned });
      await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: bet.SK } }));
    }
    const id = `${entry.at}_${randomUUID()}`;
    await client.send(
      new PutCommand({
        TableName: this.table,
        Item: { PK, SK: `RKRUN#${scope}#${id}`, kind: "RKRUN", id, ...entry, results },
      }),
    );
    return this.load(scope);
  }

  async state(scope: string, memberIds: string[], actorId: string) {
    const table = await this.settleIfCrashed(scope, await this.load(scope));
    const [bets, runs, chips] = await Promise.all([
      this.bets(scope, table.roundId),
      client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": PK, ":sk": `RKRUN#${scope}#` },
          ScanIndexForward: false,
          Limit: 1,
        }),
      ),
      this.casino.table_(scope, memberIds, actorId),
    ]);
    const allowed = new Set(memberIds);
    const last = (runs.Items ?? [])[0] as
      { id: string; crash: number; at: string; seed: string; hash: string; results: unknown[] } | undefined;
    return {
      now: Date.now(),
      k: ROCKET_K,
      phase: table.phase,
      roundId: table.roundId,
      launchAt: table.launchAt ?? null,
      startAt: table.startAt ?? null,
      // punkt wybuchu znamy dopiero po wybuchu; w locie tylko skrót do sprawdzenia
      hash: table.hash ?? null,
      players: chips.players,
      bets: bets
        .filter(bet => allowed.has(bet.memberId))
        .map(bet => ({
          memberId: bet.memberId,
          amount: bet.amount,
          auto: bet.auto ?? null,
          ready: Boolean(bet.ready),
          cashout: bet.cashout ?? null,
          returned: bet.returned ?? null,
        })),
      history: table.history.map(item => item.crash),
      last: last
        ? { id: last.id, crash: last.crash, at: last.at, seed: last.seed, hash: last.hash, results: last.results }
        : null,
    };
  }

  async bet(scope: string, actorId: string, amount: number, auto: number | null): Promise<void> {
    const table = await this.settleIfCrashed(scope, await this.load(scope));
    if (table.phase !== "betting") throw gameError("round_running");
    const key = rocketBetKey(scope, table.roundId, actorId);
    const previous = await client.send(new GetCommand({ TableName: this.table, Key: key }));
    await swapStake({
      table: this.table,
      chips: await this.casino.ensure(scope, actorId),
      bet: key,
      previous: previous.Item,
      oldTotal: (previous.Item?.amount as number | undefined) ?? 0,
      total: amount,
      item:
        amount === 0
          ? null
          : {
              kind: "RKBET",
              memberId: actorId,
              amount,
              auto: auto ?? null,
              ready: false,
              cashout: null,
              returned: null,
            },
      round: {
        key: rocketKey(scope),
        condition: "roundId = :round AND phase = :betting",
        values: { ":round": table.roundId, ":betting": "betting" },
      },
    });
  }

  /** Gotowy; start według poczekalni (patrz lobby.ts) robi advance(). */
  async ready(scope: string, actorId: string, ready: boolean): Promise<void> {
    const table = await this.settleIfCrashed(scope, await this.load(scope));
    if (table.phase !== "betting") throw gameError("round_running");
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: rocketBetKey(scope, table.roundId, actorId),
          UpdateExpression: "SET ready = :ready",
          ConditionExpression: "attribute_exists(SK)",
          ExpressionAttributeValues: { ":ready": ready },
        }),
      );
    } catch {
      throw gameError("no_bets");
    }
  }

  /** Krok gry: rozliczenie po wybuchu, poczekalnia, start lotu. Zwraca, czy coś się zmieniło i kiedy zajrzeć znowu. */
  async advance(scope: string, present: string[]): Promise<Tick> {
    const loaded = await this.load(scope);
    const table = await this.settleIfCrashed(scope, loaded);
    const crashed = table.roundId !== loaded.roundId;
    if (table.phase === "flying") return { changed: crashed, wakeAt: table.crashAt ?? null };
    const bets = await this.bets(scope, table.roundId);
    const current = table.launchAt ?? null;
    const decision = decide(
      bets.map(bet => ({ memberId: bet.memberId, ready: Boolean(bet.ready) })),
      present,
      current,
    );
    if (!decision.start) {
      if (decision.launchAt === current) return { changed: crashed, wakeAt: current };
      const saved = await client
        .send(
          new UpdateCommand({
            TableName: this.table,
            Key: rocketKey(scope),
            UpdateExpression: decision.launchAt === null ? "REMOVE launchAt" : "SET launchAt = :at",
            ConditionExpression: "roundId = :round AND phase = :betting",
            ExpressionAttributeValues:
              decision.launchAt === null
                ? { ":round": table.roundId, ":betting": "betting" }
                : { ":at": decision.launchAt, ":round": table.roundId, ":betting": "betting" },
          }),
        )
        .then(() => true)
        .catch(() => false);
      return { changed: crashed || saved, wakeAt: decision.launchAt };
    }
    const { crash, seed, hash } = drawCrash();
    const startAt = Date.now() + COUNTDOWN_MS;
    const crashAt = startAt + Math.round(crashTimeMs(crash));
    const launched = await client
      .send(
        new UpdateCommand({
          TableName: this.table,
          Key: rocketKey(scope),
          UpdateExpression:
            "SET phase = :flying, startAt = :start, crashAt = :crashAt, crash = :crash, seed = :seed, #hash = :hash REMOVE launchAt",
          ConditionExpression: "roundId = :round AND phase = :betting",
          ExpressionAttributeNames: { "#hash": "hash" },
          ExpressionAttributeValues: {
            ":flying": "flying",
            ":start": startAt,
            ":crashAt": crashAt,
            ":crash": crash,
            ":seed": seed,
            ":hash": hash,
            ":round": table.roundId,
            ":betting": "betting",
          },
        }),
      )
      .then(() => true)
      .catch(() => false);
    if (!launched) return { changed: crashed, wakeAt: null };
    // zakłady bez „Gotowy” nie lecą: żetony wracają
    for (const bet of bets) {
      if (bet.ready) continue;
      await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: bet.SK } }));
      await this.casino.adjust(scope, bet.memberId, bet.amount).catch(() => {});
    }
    return { changed: true, wakeAt: crashAt };
  }

  /** Wysiadka: mnożnik liczony na zegarze serwera; po wybuchu za późno. Wypłata od razu. */
  async cashout(scope: string, actorId: string): Promise<number> {
    const table = await this.load(scope);
    const now = Date.now();
    if (table.phase !== "flying" || now < (table.startAt ?? Infinity)) throw gameError("not_flying");
    if (now >= (table.crashAt ?? 0)) throw gameError("too_late");
    const key = rocketBetKey(scope, table.roundId, actorId);
    const found = await client.send(new GetCommand({ TableName: this.table, Key: key }));
    const bet = found.Item as RocketBet | undefined;
    if (!bet) throw gameError("no_bets");
    let multiplier = multiplierAt(now - table.startAt!);
    // automat wysiadłby wcześniej, więc dostajesz jego mnożnik
    if (bet.auto && bet.auto <= multiplier) multiplier = bet.auto;
    const returned = Math.floor(bet.amount * multiplier);
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: key,
          UpdateExpression: "SET cashout = :m, returned = :r",
          ConditionExpression: "attribute_exists(SK) AND (attribute_not_exists(cashout) OR cashout = :null)",
          ExpressionAttributeValues: { ":m": multiplier, ":r": returned, ":null": null },
        }),
      );
    } catch {
      throw gameError("already_out");
    }
    await this.casino.settle(scope, actorId, bet.amount, returned);
    return multiplier;
  }
}

/* ═════════════════════════ BLACKJACK ═════════════════════════ */

const DECKS = 6;
const TURN_MS = 30_000;
/** Kogo nie ma przy stole, za tego krupier stoi już po tylu ms jego tury. */
const ABSENT_TURN_MS = 5_000;

export const bjBetInput = z.object({ amount: z.number().int().min(0).max(100_000) });
export const bjActionInput = z.object({ action: z.enum(["hit", "stand", "double", "split"]) });

type Hand = { cards: number[]; bet: number; doubled: boolean; done: boolean; fromSplit: boolean };
type Seat = { memberId: string; bet: number; ready: boolean; hands: Hand[] };
type HandResult = {
  cards: number[];
  bet: number;
  total: number;
  outcome: "blackjack" | "win" | "push" | "lose" | "bust";
  returned: number;
};
type BjTable = {
  version: number;
  phase: "betting" | "playing";
  roundId: string;
  shoe: number[];
  seats: Seat[];
  dealer: number[];
  turn: { seat: number; hand: number } | null;
  deadline: number | null;
  launchAt?: number | null;
  last: {
    id: string;
    dealer: number[];
    dealerTotal: number;
    seats: { memberId: string; hands: HandResult[]; staked: number; returned: number }[];
  } | null;
};

const bjKey = (scope: string) => ({ PK, SK: `BJ#${scope}` });

/** Karta to liczba 0–51: ranga = c % 13 (0 = as, 9–12 = dziesiątka i figury), kolor = c / 13. */
export const rankOf = (card: number) => card % 13;
const cardValue = (card: number) => (rankOf(card) === 0 ? 11 : Math.min(10, rankOf(card) + 1));

export function handTotal(cards: number[]): { total: number; soft: boolean } {
  let total = cards.reduce((sum, card) => sum + cardValue(card), 0);
  let aces = cards.filter(card => rankOf(card) === 0).length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

export const isBlackjack = (hand: { cards: number[]; fromSplit?: boolean }) =>
  !hand.fromSplit && hand.cards.length === 2 && handTotal(hand.cards).total === 21;

function freshShoe(): number[] {
  const shoe: number[] = [];
  for (let deck = 0; deck < DECKS; deck++) for (let card = 0; card < 52; card++) shoe.push(card);
  for (let index = shoe.length - 1; index > 0; index--) {
    const swap = randomInt(index + 1);
    [shoe[index], shoe[swap]] = [shoe[swap]!, shoe[index]!];
  }
  return shoe;
}

/** Krupier dobiera do 16 i stoi na każdych 17 (także miękkich). */
export function dealerPlay(dealer: number[], draw: () => number): number[] {
  const cards = [...dealer];
  while (handTotal(cards).total < 17) cards.push(draw());
  return cards;
}

/** Wynik ręki gracza przeciw krupierowi; returned zawiera stawkę. */
export function judge(hand: Hand, dealer: number[]): HandResult {
  const player = handTotal(hand.cards).total;
  const house = handTotal(dealer).total;
  const base = { cards: hand.cards, bet: hand.bet, total: player };
  if (player > 21) return { ...base, outcome: "bust", returned: 0 };
  const dealerBj = dealer.length === 2 && house === 21;
  if (isBlackjack(hand))
    return dealerBj
      ? { ...base, outcome: "push", returned: hand.bet }
      : { ...base, outcome: "blackjack", returned: Math.floor(hand.bet * 2.5) };
  if (dealerBj) return { ...base, outcome: "lose", returned: 0 };
  if (house > 21 || player > house) return { ...base, outcome: "win", returned: hand.bet * 2 };
  if (player === house) return { ...base, outcome: "push", returned: hand.bet };
  return { ...base, outcome: "lose", returned: 0 };
}

export class BlackjackGame {
  constructor(
    private readonly table: string,
    private readonly casino: Casino,
  ) {}

  private async load(scope: string): Promise<BjTable> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: bjKey(scope) }));
    if (found.Item) return found.Item as unknown as BjTable;
    const fresh: BjTable = {
      version: 0,
      phase: "betting",
      roundId: randomUUID(),
      shoe: freshShoe(),
      seats: [],
      dealer: [],
      turn: null,
      deadline: null,
      last: null,
    };
    await client
      .send(
        new PutCommand({
          TableName: this.table,
          Item: { ...bjKey(scope), kind: "BJ", ...fresh },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      )
      .catch(() => {});
    return (await client.send(new GetCommand({ TableName: this.table, Key: bjKey(scope) }))).Item as unknown as BjTable;
  }

  /** Zapis z blokadą optymistyczną: jeśli ktoś zmienił stół w międzyczasie, odbijamy się i klient spróbuje znowu. */
  private async save(scope: string, table: BjTable, expected: number): Promise<void> {
    try {
      await client.send(
        new PutCommand({
          TableName: this.table,
          Item: { ...bjKey(scope), kind: "BJ", ...table, version: expected + 1 },
          ConditionExpression: "version = :expected",
          ExpressionAttributeValues: { ":expected": expected },
        }),
      );
    } catch {
      throw gameError("table_busy");
    }
  }

  private draw(table: BjTable): number {
    if (!table.shoe.length) table.shoe = freshShoe();
    return table.shoe.pop()!;
  }

  /** Przesuwa turę na następną niezakończoną rękę; gdy nie ma, gra krupier i rozliczamy. */
  private async nextTurn(scope: string, table: BjTable): Promise<void> {
    for (let seat = 0; seat < table.seats.length; seat++) {
      const hands = table.seats[seat]!.hands;
      for (let hand = 0; hand < hands.length; hand++) {
        if (!hands[hand]!.done) {
          table.turn = { seat, hand };
          table.deadline = Date.now() + TURN_MS;
          return;
        }
      }
    }
    table.turn = null;
    table.deadline = null;
    await this.finish(scope, table);
  }

  private async finish(scope: string, table: BjTable): Promise<void> {
    const anyAlive = table.seats.some(seat =>
      seat.hands.some(hand => handTotal(hand.cards).total <= 21 && !isBlackjack(hand)),
    );
    const dealer = anyAlive ? dealerPlay(table.dealer, () => this.draw(table)) : table.dealer;
    const seats = [];
    for (const seat of table.seats) {
      const hands = seat.hands.map(hand => judge(hand, dealer));
      const staked = hands.reduce((sum, hand) => sum + hand.bet, 0);
      const returned = hands.reduce((sum, hand) => sum + hand.returned, 0);
      await this.casino.settle(scope, seat.memberId, staked, returned);
      seats.push({ memberId: seat.memberId, hands, staked, returned });
    }
    table.last = { id: randomUUID(), dealer, dealerTotal: handTotal(dealer).total, seats };
    table.phase = "betting";
    table.roundId = randomUUID();
    table.seats = [];
    table.dealer = [];
    if (table.shoe.length < 75) table.shoe = freshShoe();
  }

  private async deal(scope: string, table: BjTable): Promise<void> {
    if (table.shoe.length < 75) table.shoe = freshShoe();
    table.phase = "playing";
    table.last = null;
    for (const seat of table.seats)
      seat.hands = [{ cards: [], bet: seat.bet, doubled: false, done: false, fromSplit: false }];
    table.dealer = [];
    for (let round = 0; round < 2; round++) {
      for (const seat of table.seats) seat.hands[0]!.cards.push(this.draw(table));
      table.dealer.push(this.draw(table));
    }
    // krupier zagląda pod kartę przy asie albo dziesiątce: przy blackjacku runda kończy się od razu
    const dealerBj = handTotal(table.dealer).total === 21;
    for (const seat of table.seats) if (isBlackjack(seat.hands[0]!) || dealerBj) seat.hands[0]!.done = true;
    if (dealerBj) {
      table.turn = null;
      await this.finish(scope, table);
      return;
    }
    await this.nextTurn(scope, table);
  }

  /** Kiedy kończy się bieżąca tura: po 30 s, a gdy gracza nie ma przy stole, już po 5 s. */
  private turnEnds(table: BjTable, present: string[] | null): number | null {
    if (table.phase !== "playing" || !table.turn || !table.deadline) return null;
    const memberId = table.seats[table.turn.seat]?.memberId;
    if (present && memberId && !present.includes(memberId))
      return Math.min(table.deadline, table.deadline - TURN_MS + ABSENT_TURN_MS);
    return table.deadline;
  }

  /** Przeterminowana tura (albo nieobecny gracz): stoi za gracza. */
  private async expire(scope: string, table: BjTable, present: string[] | null = null): Promise<boolean> {
    let changed = false;
    while (table.phase === "playing" && table.turn && Date.now() > (this.turnEnds(table, present) ?? Infinity)) {
      table.seats[table.turn.seat]!.hands[table.turn.hand]!.done = true;
      await this.nextTurn(scope, table);
      changed = true;
    }
    return changed;
  }

  /**
   * Krok gry: poczekalnia i rozdanie, tury nieobecnych i przeterminowane. Zapis z blokadą wersji, przy kolizji ponawiamy.
   * Żetony za miejsca bez „Gotowy” wracają dopiero po udanym zapisie, żeby nie oddać ich dwa razy.
   */
  async advance(scope: string, present: string[]): Promise<Tick> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const table = await this.load(scope);
      const version = table.version;
      let changed = false;
      let refunds: Seat[] = [];
      if (table.phase === "betting") {
        const current = table.launchAt ?? null;
        const decision = decide(
          table.seats.map(seat => ({ memberId: seat.memberId, ready: seat.ready })),
          present,
          current,
        );
        if (decision.start) {
          refunds = table.seats.filter(seat => !seat.ready);
          table.seats = table.seats.filter(seat => seat.ready);
          table.launchAt = null;
          await this.deal(scope, table);
          changed = true;
        } else if (decision.launchAt !== current) {
          table.launchAt = decision.launchAt;
          changed = true;
        }
      }
      if (await this.expire(scope, table, present)) changed = true;
      const wakeAt = table.phase === "betting" ? (table.launchAt ?? null) : this.turnEnds(table, present);
      if (!changed) return { changed: false, wakeAt };
      try {
        await this.save(scope, table, version);
      } catch {
        continue;
      }
      for (const seat of refunds) await this.casino.adjust(scope, seat.memberId, seat.bet).catch(() => {});
      return { changed: true, wakeAt };
    }
    return { changed: false, wakeAt: null };
  }

  async state(scope: string, memberIds: string[], actorId: string) {
    const table = await this.load(scope);
    const chips = await this.casino.table_(scope, memberIds, actorId);
    const hideHole = table.phase === "playing";
    return {
      now: Date.now(),
      version: table.version,
      phase: table.phase,
      roundId: table.roundId,
      launchAt: table.launchAt ?? null,
      shoeLeft: table.shoe.length,
      shoeSize: DECKS * 52,
      players: chips.players,
      seats: table.seats.map(seat => ({
        memberId: seat.memberId,
        bet: seat.bet,
        ready: seat.ready,
        hands: seat.hands.map(hand => ({
          cards: hand.cards,
          bet: hand.bet,
          doubled: hand.doubled,
          done: hand.done,
          fromSplit: hand.fromSplit,
          total: handTotal(hand.cards).total,
        })),
      })),
      // zakryta karta krupiera nie wychodzi z serwera, dopóki trwa gra
      dealer: hideHole ? [table.dealer[0], null] : table.dealer,
      dealerTotal: hideHole
        ? table.dealer[0] !== undefined
          ? handTotal([table.dealer[0]]).total
          : 0
        : handTotal(table.dealer).total,
      turn: table.turn,
      deadline: table.deadline,
      last: table.last,
    };
  }

  async bet(scope: string, actorId: string, amount: number): Promise<void> {
    const table = await this.load(scope);
    const version = table.version;
    if (table.phase !== "betting") throw gameError("round_running");
    const seat = table.seats.find(item => item.memberId === actorId);
    await this.casino.adjust(scope, actorId, (seat?.bet ?? 0) - amount);
    try {
      if (amount === 0) table.seats = table.seats.filter(item => item.memberId !== actorId);
      else if (seat) Object.assign(seat, { bet: amount, ready: false });
      else {
        if (table.seats.length >= 7) throw gameError("table_full");
        table.seats.push({ memberId: actorId, bet: amount, ready: false, hands: [] });
      }
      await this.save(scope, table, version);
    } catch (error) {
      await this.casino.adjust(scope, actorId, amount - (seat?.bet ?? 0)).catch(() => {});
      throw error;
    }
  }

  async ready(scope: string, actorId: string, ready: boolean): Promise<void> {
    const table = await this.load(scope);
    const version = table.version;
    if (table.phase !== "betting") throw gameError("round_running");
    const seat = table.seats.find(item => item.memberId === actorId);
    if (!seat) throw gameError("no_bets");
    seat.ready = ready;
    await this.save(scope, table, version);
  }

  async act(scope: string, actorId: string, action: "hit" | "stand" | "double" | "split"): Promise<void> {
    const table = await this.load(scope);
    const version = table.version;
    await this.expire(scope, table);
    if (table.phase !== "playing" || !table.turn) throw gameError("not_your_turn");
    const seat = table.seats[table.turn.seat]!;
    if (seat.memberId !== actorId) throw gameError("not_your_turn");
    const hand = seat.hands[table.turn.hand]!;

    if (action === "hit") {
      hand.cards.push(this.draw(table));
      if (handTotal(hand.cards).total >= 21) hand.done = true;
    } else if (action === "stand") {
      hand.done = true;
    } else if (action === "double") {
      if (hand.cards.length !== 2) throw gameError("cannot_double");
      await this.casino.adjust(scope, actorId, -hand.bet);
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(this.draw(table));
      hand.done = true;
    } else {
      const [first, second] = hand.cards;
      if (seat.hands.length !== 1 || hand.cards.length !== 2 || cardValue(first!) !== cardValue(second!))
        throw gameError("cannot_split");
      await this.casino.adjust(scope, actorId, -hand.bet);
      const aces = rankOf(first!) === 0;
      seat.hands = [
        { cards: [first!, this.draw(table)], bet: hand.bet, doubled: false, done: aces, fromSplit: true },
        { cards: [second!, this.draw(table)], bet: hand.bet, doubled: false, done: aces, fromSplit: true },
      ];
      for (const item of seat.hands) if (handTotal(item.cards).total === 21) item.done = true;
    }
    table.deadline = Date.now() + TURN_MS;
    const current = seat.hands[table.turn.hand];
    if (!current || current.done) await this.nextTurn(scope, table);
    try {
      await this.save(scope, table, version);
    } catch (error) {
      // stół zmienił się w międzyczasie: oddajemy żetony za podwojenie albo rozdzielenie
      if (action === "double" || action === "split")
        await this.casino.adjust(scope, actorId, hand.bet / (action === "double" ? 2 : 1)).catch(() => {});
      throw error;
    }
  }
}

/* ═════════════════════════ KOŁO FORTUNY ═════════════════════════ */

export const wheelSpinInput = z.object({
  question: z.string().trim().min(1).max(60),
  participants: z.array(z.string().min(8).max(40)).min(2).max(20),
  /** opcjonalnie: przegrany płaci rachunek (powstaje wydatek opłacony przez kręcącego, cały na wylosowaną osobę) */
  bill: z
    .object({
      title: z.string().trim().min(1).max(80),
      amountCents: z.number().int().min(1).max(100_000_000),
      receiptKey: z.string().regex(/^media\/receipts\/[a-z0-9-]+\/[a-z0-9-]+\.jpg$/),
      category: z.enum(["food", "drinks", "transport", "stay", "tickets", "shopping", "other"]),
    })
    .nullable()
    .optional(),
});

export type WheelSpin = {
  id: string;
  at: string;
  actorId: string;
  question: string;
  participants: string[];
  winner: string;
  expenseId: string | null;
  amountCents: number | null;
};

export class WheelGame {
  constructor(private readonly table: string) {}

  /** Losowanie po stronie serwera; wynik zapisany na zawsze, każdy przy stole ogląda to samo kręcenie. */
  async spin(
    scope: string,
    actorId: string,
    question: string,
    participants: string[],
    expense: { id: string; amountCents: number } | null,
    winner: string,
  ): Promise<WheelSpin> {
    const at = new Date().toISOString();
    const spin: WheelSpin = {
      id: `${at}_${randomUUID()}`,
      at,
      actorId,
      question,
      participants,
      winner,
      expenseId: expense?.id ?? null,
      amountCents: expense?.amountCents ?? null,
    };
    await client.send(
      new PutCommand({ TableName: this.table, Item: { PK, SK: `WHEEL#${scope}#${spin.id}`, kind: "WHEEL", ...spin } }),
    );
    return spin;
  }

  draw(participants: string[]): string {
    return participants[randomInt(participants.length)]!;
  }

  async recent(scope: string): Promise<WheelSpin[]> {
    const page = await client.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": PK, ":sk": `WHEEL#${scope}#` },
        ScanIndexForward: false,
        Limit: 15,
      }),
    );
    return ((page.Items ?? []) as WheelSpin[]).map(
      ({ id, at, actorId, question, participants, winner, expenseId, amountCents }) => ({
        id,
        at,
        actorId,
        question,
        participants,
        winner,
        expenseId: expenseId ?? null,
        amountCents: amountCents ?? null,
      }),
    );
  }
}
