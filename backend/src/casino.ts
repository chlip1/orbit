import { randomInt, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { z } from "zod";
import { decide } from "./lobby.js";

/**
 * Kasyno na żetony, osobne dla każdej grupy (scope: id grupy albo „all”).
 * Gracze obstawiają (żetony z zakładów są od razu zablokowane) i klikają „Gotowy”.
 * Gdy gotowi są wszyscy z zakładami na stole, serwer sam kręci, losuje i rozlicza wszystkich naraz.
 * Żadnych prawdziwych pieniędzy.
 */

const PK = "GROUP#main";
/** Żetonów nikt nie dostaje z automatu: przydziela je tylko admin. */
export const START_CHIPS = 0;
const HISTORY = 15;

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export const betInput = z.object({
  type: z.enum(["straight", "red", "black", "even", "odd", "low", "high", "dozen", "column", "numbers"]),
  value: z.number().int().min(0).max(36).optional(),
  /** zakłady wewnętrzne na kilka liczb: split, ulica, trio, narożnik, pierwsza czwórka, six line */
  numbers: z.array(z.number().int().min(0).max(36)).min(2).max(6).optional(),
  amount: z.number().int().min(1).max(100_000),
});

/** Wszystkie dozwolone zakłady wewnętrzne europejskiej ruletki, jako posortowane listy liczb. */
export const INSIDE_BETS: Set<string> = (() => {
  const sets: number[][] = [];
  for (let n = 1; n <= 36; n++) {
    if (n % 3 !== 0) sets.push([n, n + 1]); // split poziomy
    if (n <= 33) sets.push([n, n + 3]); // split pionowy
    if (n % 3 !== 0 && n <= 32) sets.push([n, n + 1, n + 3, n + 4]); // narożnik
  }
  sets.push([0, 1], [0, 2], [0, 3]); // splity z zerem
  for (let row = 0; row < 12; row++) sets.push([3 * row + 1, 3 * row + 2, 3 * row + 3]); // ulica
  for (let row = 0; row < 11; row++) sets.push([1, 2, 3, 4, 5, 6].map(offset => 3 * row + offset)); // six line
  sets.push([0, 1, 2], [0, 2, 3], [0, 1, 2, 3]); // trio i pierwsza czwórka
  return new Set(sets.map(numbers => [...numbers].sort((a, b) => a - b).join("-")));
})();

export const betsInput = z.object({ bets: z.array(betInput).max(80) });

export const readyInput = z.object({ ready: z.boolean() });

export const grantInput = z.object({
  memberId: z.string().min(8).max(40),
  amount: z
    .number()
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine(value => value !== 0),
});

export type Bet = z.infer<typeof betInput>;

/** Wynik kroku gry: czy coś się zmieniło (trzeba powiadomić graczy) i kiedy serwer ma sam zajrzeć znowu. */
export type Tick = { changed: boolean; wakeAt: number | null };

/** Ile żetonów wraca za zakład (razem ze stawką); 0, gdy przegrany. */
export function payout(bet: Bet, number: number): number {
  const n = number;
  const win = (() => {
    switch (bet.type) {
      case "straight":
        return bet.value === n;
      case "red":
        return RED.has(n);
      case "black":
        return n > 0 && !RED.has(n);
      case "even":
        return n > 0 && n % 2 === 0;
      case "odd":
        return n % 2 === 1;
      case "low":
        return n >= 1 && n <= 18;
      case "high":
        return n >= 19;
      case "dozen":
        return n > 0 && Math.ceil(n / 12) === bet.value;
      case "column":
        return n > 0 && ((n - 1) % 3) + 1 === bet.value;
      case "numbers":
        return bet.numbers?.includes(n) ?? false;
    }
  })();
  if (!win) return 0;
  // wewnętrzne: 36 / liczba pól (split 18×, ulica 12×, narożnik 9×, six line 6×) razem ze stawką
  const multiplier =
    bet.type === "numbers"
      ? 36 / bet.numbers!.length
      : bet.type === "straight"
        ? 36
        : bet.type === "dozen" || bet.type === "column"
          ? 3
          : 2;
  return bet.amount * multiplier;
}

export function betProblem(bet: Bet): string | null {
  if (bet.type === "numbers") {
    const sorted = [...new Set(bet.numbers ?? [])].sort((a, b) => a - b);
    return sorted.length === (bet.numbers ?? []).length && INSIDE_BETS.has(sorted.join("-")) ? null : "invalid_bet";
  }
  if (bet.type === "straight" && bet.value === undefined) return "invalid_bet";
  if ((bet.type === "dozen" || bet.type === "column") && (bet.value === undefined || bet.value < 1 || bet.value > 3))
    return "invalid_bet";
  return null;
}

type Chips = {
  memberId: string;
  balance: number;
  wagered: number;
  won: number;
  spins: number;
  biggestWin: number;
  lastBailout: string | null;
};

type Spin = {
  id: string;
  at: string;
  number: number;
  results: { memberId: string; staked: number; returned: number }[];
};

const chipsKey = (scope: string, memberId: string) => ({ PK, SK: `CHIPS#${scope}#${memberId}` });
const betKey = (scope: string, round: string, memberId: string) => ({ PK, SK: `BET#${scope}#${round}#${memberId}` });
const roundKey = (scope: string) => ({ PK, SK: `ROUND#${scope}` });

type Key = { PK: string; SK: string };

/**
 * Zmiana zakładu jako jedna transakcja: saldo, wiersz zakładu (z warunkiem, że od odczytu nikt go nie ruszył)
 * i sprawdzenie, że runda wciąż przyjmuje zakłady. Równoległe żądania nie zwrócą stawki dwa razy:
 * przegrany dostaje „table_busy” i handler próbuje jeszcze raz na świeżym odczycie.
 */
export type StakeSwap = {
  table: string;
  chips: Key;
  bet: Key;
  previous: Record<string, unknown> | undefined;
  oldTotal: number;
  total: number;
  item: Record<string, unknown> | null;
  round: { key: Key; condition: string; values: Record<string, unknown> };
};

const stakeError = (code: string) => Object.assign(new Error(code), { code });

export async function swapStake({
  table,
  chips,
  bet,
  previous,
  oldTotal,
  total,
  item,
  round,
}: StakeSwap): Promise<void> {
  const diff = total - oldTotal;
  if (!previous && !item) return;
  const rev = previous?.rev as string | undefined;
  const betCondition = !previous
    ? { ConditionExpression: "attribute_not_exists(SK)" }
    : rev
      ? {
          ConditionExpression: "#rev = :rev",
          ExpressionAttributeNames: { "#rev": "rev" },
          ExpressionAttributeValues: { ":rev": rev },
        }
      : {
          ConditionExpression: "attribute_exists(SK) AND attribute_not_exists(#rev)",
          ExpressionAttributeNames: { "#rev": "rev" },
        };
  const items = [
    ...(diff !== 0
      ? [
          {
            Update: {
              TableName: table,
              Key: chips,
              UpdateExpression: "SET balance = balance - :diff",
              ConditionExpression: diff > 0 ? "balance >= :diff" : "attribute_exists(SK)",
              ExpressionAttributeValues: { ":diff": diff },
            },
          },
        ]
      : []),
    item
      ? { Put: { TableName: table, Item: { ...bet, ...item, rev: randomUUID() }, ...betCondition } }
      : { Delete: { TableName: table, Key: bet, ...betCondition } },
    {
      ConditionCheck: {
        TableName: table,
        Key: round.key,
        ConditionExpression: round.condition,
        ExpressionAttributeValues: round.values,
      },
    },
  ];
  try {
    await client.send(new TransactWriteCommand({ TransactItems: items }));
  } catch (error) {
    const reasons = (error as { CancellationReasons?: { Code?: string }[] }).CancellationReasons;
    if (diff > 0 && reasons?.[0]?.Code === "ConditionalCheckFailed") throw stakeError("not_enough_chips");
    const name = (error as { name?: string }).name;
    if (name === "TransactionCanceledException" || name === "TransactionConflictException")
      throw stakeError("table_busy");
    throw error;
  }
}

export class Casino {
  constructor(private readonly table: string) {}

  private async round(scope: string): Promise<string> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: roundKey(scope) }));
    if (found.Item) return found.Item.roundId as string;
    const roundId = randomUUID();
    await client
      .send(
        new PutCommand({
          TableName: this.table,
          Item: { ...roundKey(scope), kind: "ROUND", roundId },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      )
      .catch(() => {});
    const again = await client.send(new GetCommand({ TableName: this.table, Key: roundKey(scope) }));
    return again.Item!.roundId as string;
  }

  private async ensureChips(scope: string, memberId: string): Promise<void> {
    await client
      .send(
        new PutCommand({
          TableName: this.table,
          Item: {
            ...chipsKey(scope, memberId),
            kind: "CHIPS",
            memberId,
            balance: START_CHIPS,
            wagered: 0,
            won: 0,
            spins: 0,
            biggestWin: 0,
            lastBailout: null,
          },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      )
      .catch(() => {});
  }

  private async query(prefix: string): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let cursor: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": PK, ":sk": prefix },
          ExclusiveStartKey: cursor,
          ScanIndexForward: false,
        }),
      );
      items.push(...((page.Items ?? []) as Record<string, unknown>[]));
      cursor = page.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (cursor);
    return items;
  }

  /** Odczyt stołu. Bez zapisów, bo klienci pytają co sekundę: brak konta żetonów to po prostu startowe 1000. */
  async table_(scope: string, memberIds: string[], actorId: string) {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: roundKey(scope) }));
    const roundId = (found.Item?.roundId as string | undefined) ?? "none";
    const launchAt = (found.Item?.launchAt as number | undefined) ?? null;
    const [chips, bets, spins] = await Promise.all([
      this.query(`CHIPS#${scope}#`),
      this.query(`BET#${scope}#${roundId}#`),
      client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": PK, ":sk": `SPIN#${scope}#` },
          ScanIndexForward: false,
          Limit: HISTORY,
        }),
      ),
    ]);
    const allowed = new Set(memberIds);
    const rows = (chips as unknown as Chips[]).filter(row => allowed.has(row.memberId));
    if (!rows.some(row => row.memberId === actorId)) {
      rows.push({
        memberId: actorId,
        balance: START_CHIPS,
        wagered: 0,
        won: 0,
        spins: 0,
        biggestWin: 0,
        lastBailout: null,
      });
    }
    return {
      roundId,
      launchAt,
      now: Date.now(),
      players: rows.map(({ memberId, balance, wagered, won, spins: count, biggestWin, lastBailout }) => ({
        memberId,
        balance,
        wagered,
        won,
        spins: count,
        biggestWin,
        lastBailout,
      })),
      bets: bets
        .filter(row => allowed.has(row.memberId as string))
        .map(row => ({
          memberId: row.memberId as string,
          bets: row.bets as Bet[],
          total: row.total as number,
          ready: Boolean(row.ready),
        })),
      spins: ((spins.Items ?? []) as Spin[]).map(({ id, at, number, results }) => ({ id, at, number, results })),
    };
  }

  /** Zastępuje moje zakłady w bieżącej rundzie; różnica żetonów od razu schodzi z konta albo wraca. */
  async placeBets(scope: string, actorId: string, bets: Bet[]): Promise<void> {
    await this.ensureChips(scope, actorId);
    const roundId = await this.round(scope);
    const previous = await client.send(new GetCommand({ TableName: this.table, Key: betKey(scope, roundId, actorId) }));
    const total = bets.reduce((sum, bet) => sum + bet.amount, 0);
    await swapStake({
      table: this.table,
      chips: chipsKey(scope, actorId),
      bet: betKey(scope, roundId, actorId),
      previous: previous.Item,
      oldTotal: (previous.Item?.total as number | undefined) ?? 0,
      total,
      item:
        total === 0
          ? null
          : { kind: "BET", memberId: actorId, bets, total, ready: false, at: new Date().toISOString() },
      round: { key: roundKey(scope), condition: "roundId = :round", values: { ":round": roundId } },
    });
  }

  /** Poczekalnia (zasady w lobby.ts): ustawia odliczanie albo kręci. Zwraca, czy stół się zmienił i kiedy znów zajrzeć. */
  async lobby(scope: string, present: string[]): Promise<Tick> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: roundKey(scope) }));
    if (!found.Item) return { changed: false, wakeAt: null };
    const roundId = found.Item.roundId as string;
    const current = (found.Item.launchAt as number | undefined) ?? null;
    const bets = await this.query(`BET#${scope}#${roundId}#`);
    const decision = decide(
      bets.map(row => ({ memberId: row.memberId as string, ready: Boolean(row.ready) })),
      present,
      current,
    );
    if (decision.start) {
      const spun = await this.spin(scope, roundId)
        .then(() => true)
        .catch(() => false);
      return { changed: spun, wakeAt: null };
    }
    if (decision.launchAt === current) return { changed: false, wakeAt: current };
    const saved = await client
      .send(
        new UpdateCommand({
          TableName: this.table,
          Key: roundKey(scope),
          UpdateExpression: decision.launchAt === null ? "REMOVE launchAt" : "SET launchAt = :at",
          ConditionExpression: "roundId = :round",
          ExpressionAttributeValues:
            decision.launchAt === null ? { ":round": roundId } : { ":at": decision.launchAt, ":round": roundId },
        }),
      )
      .then(() => true)
      .catch(() => false);
    return { changed: saved, wakeAt: decision.launchAt };
  }

  async setReady(scope: string, actorId: string, ready: boolean): Promise<void> {
    const roundId = await this.round(scope);
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: betKey(scope, roundId, actorId),
          UpdateExpression: "SET ready = :ready",
          ConditionExpression: "attribute_exists(SK)",
          ExpressionAttributeValues: { ":ready": ready },
        }),
      );
    } catch {
      throw Object.assign(new Error("no_bets"), { code: "no_bets" });
    }
  }

  /** Losowanie po stronie serwera, rozliczenie wszystkich zakładów rundy, nowa runda. */
  private async spin(scope: string, roundId: string): Promise<Spin> {
    // nowa runda bez poczekalni
    // zajmujemy rundę: drugi równoczesny „zakręć” odbije się od warunku
    await client.send(
      new UpdateCommand({
        TableName: this.table,
        Key: roundKey(scope),
        UpdateExpression: "SET roundId = :next REMOVE launchAt",
        ConditionExpression: "roundId = :current",
        ExpressionAttributeValues: { ":next": randomUUID(), ":current": roundId },
      }),
    );
    const number = randomInt(37);
    const bets = await this.query(`BET#${scope}#${roundId}#`);
    const results: Spin["results"] = [];
    for (const row of bets) {
      const memberId = row.memberId as string;
      // zakład bez „Gotowy” nie gra: żetony wracają
      if (!row.ready) {
        await this.adjust(scope, memberId, row.total as number).catch(() => {});
        await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: row.SK as string } }));
        continue;
      }
      const placed = row.bets as Bet[];
      const staked = row.total as number;
      const returned = placed.reduce((sum, bet) => sum + payout(bet, number), 0);
      results.push({ memberId, staked, returned });
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: chipsKey(scope, memberId),
          UpdateExpression:
            "SET balance = balance + :returned, wagered = wagered + :staked, won = won + :returned, spins = spins + :one, biggestWin = if_not_exists(biggestWin, :zero)",
          ExpressionAttributeValues: { ":returned": returned, ":staked": staked, ":one": 1, ":zero": 0 },
        }),
      );
      const net = returned - staked;
      if (net > 0) {
        await client
          .send(
            new UpdateCommand({
              TableName: this.table,
              Key: chipsKey(scope, memberId),
              UpdateExpression: "SET biggestWin = :net",
              ConditionExpression: "biggestWin < :net",
              ExpressionAttributeValues: { ":net": net },
            }),
          )
          .catch(() => {});
      }
      await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: row.SK as string } }));
    }
    const at = new Date().toISOString();
    const spin: Spin = { id: `${at}_${randomUUID()}`, at, number, results };
    await client.send(
      new PutCommand({ TableName: this.table, Item: { PK, SK: `SPIN#${scope}#${spin.id}`, kind: "SPIN", ...spin } }),
    );
    return spin;
  }

  /** Zmiana salda żetonów (blokada zakładu albo zwrot); ujemne konto jest niemożliwe. */
  async adjust(scope: string, memberId: string, delta: number): Promise<void> {
    if (delta === 0) return;
    await this.ensureChips(scope, memberId);
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: chipsKey(scope, memberId),
          UpdateExpression: "SET balance = balance + :delta",
          ConditionExpression: delta < 0 ? "balance >= :need" : "attribute_exists(SK)",
          ExpressionAttributeValues: delta < 0 ? { ":delta": delta, ":need": -delta } : { ":delta": delta },
        }),
      );
    } catch {
      throw Object.assign(new Error("not_enough_chips"), { code: "not_enough_chips" });
    }
  }

  /** Rozliczenie zakończonej gry: wypłata i statystyki gracza. */
  async settle(scope: string, memberId: string, staked: number, returned: number): Promise<void> {
    await client.send(
      new UpdateCommand({
        TableName: this.table,
        Key: chipsKey(scope, memberId),
        UpdateExpression:
          "SET balance = balance + :returned, wagered = wagered + :staked, won = won + :returned, spins = spins + :one",
        ExpressionAttributeValues: { ":returned": returned, ":staked": staked, ":one": 1 },
      }),
    );
    const net = returned - staked;
    if (net > 0) {
      await client
        .send(
          new UpdateCommand({
            TableName: this.table,
            Key: chipsKey(scope, memberId),
            UpdateExpression: "SET biggestWin = :net",
            ConditionExpression: "attribute_not_exists(biggestWin) OR biggestWin < :net",
            ExpressionAttributeValues: { ":net": net },
          }),
        )
        .catch(() => {});
    }
  }

  async ensure(scope: string, memberId: string): Promise<Key> {
    await this.ensureChips(scope, memberId);
    return chipsKey(scope, memberId);
  }

  /** Admin przydziela albo odejmuje żetony; saldo nie może zejść poniżej zera. */
  async grant(scope: string, memberId: string, amount: number): Promise<void> {
    await this.adjust(scope, memberId, amount);
  }
}

/* ───────── Wyścig ekipy: biegaczami są członkowie grupy, obstawia się zwycięzcę ───────── */

export const raceBetInput = z.object({
  runnerId: z.string().min(8).max(40),
  amount: z.number().int().min(1).max(100_000),
  /** win: na zwycięzcę (×liczba biegaczy), podium: na miejsce w top 3 (×liczba biegaczy/3, od 4 biegaczy) */
  kind: z.enum(["win", "podium"]).default("win"),
});

/** Wszystkie moje zakłady na bieg naraz: można stawiać na kilku biegaczy i mieszać rodzaje. */
export const raceBetsInput = z.object({ bets: z.array(raceBetInput).max(30) });

export type RaceBet = z.infer<typeof raceBetInput>;

/** Wypłata za zakład na wyścig (razem ze stawką). Kursy uczciwe: oczekiwana wartość równa stawce. */
export function racePayout(kind: "win" | "podium", runnerId: string, amount: number, order: string[]): number {
  const runners = order.length;
  if (kind === "win") return order[0] === runnerId ? amount * runners : 0;
  return order.slice(0, 3).includes(runnerId) ? Math.floor((amount * runners) / 3) : 0;
}

type Race = {
  id: string;
  at: string;
  runners: string[];
  winner: string;
  /** pozycje biegaczy (0–200, 2 okrążenia) w kolejnych krokach; wszyscy odtwarzają ten sam bieg */
  ticks: number[][];
  events: RaceEvent[];
  order?: string[];
  results: { memberId: string; staked: number; returned: number; bets?: (RaceBet & { returned: number })[] }[];
};

const raceRoundKey = (scope: string) => ({ PK, SK: `RROUND#${scope}` });
const raceBetKey = (scope: string, round: string, memberId: string) => ({
  PK,
  SK: `RBET#${scope}#${round}#${memberId}`,
});

export const RACE_FINISH = 200; // 2 okrążenia po 100

export type RaceEvent = {
  tick: number;
  runner: number;
  type: "turbo" | "banana" | "beer-good" | "beer-bad" | "stumble" | "sprint";
};

/**
 * Bieg na 2 okrążenia. Co krok każdy biegnie 2,5–4,5, a czasem trafia mu się zdarzenie:
 * turbo, piwko (dobre albo złe), skórka od banana, potknięcie albo sprint na ostatniej prostej.
 * Wszyscy mają te same szanse; kto pierwszy minie metę, wygrywa (remis rozstrzyga los).
 */
export function simulateRace(runners: string[]): {
  winner: string;
  ticks: number[][];
  events: RaceEvent[];
  order: string[];
} {
  const positions = runners.map(() => 0);
  const boost = runners.map(() => 0);
  const slow = runners.map(() => 0);
  const sprinted = runners.map(() => false);
  const ticks: number[][] = [positions.slice()];
  const events: RaceEvent[] = [];
  for (let tick = 1; tick <= 220; tick++) {
    for (let index = 0; index < runners.length; index++) {
      let step = randomInt(25, 46) / 10;
      if (slow[index]! > 0) {
        step = 0.6;
        slow[index]! -= 1;
      } else if (boost[index]! > 0) {
        step += 3;
        boost[index]! -= 1;
      }
      const position = positions[index]!;
      const calm = boost[index] === 0 && slow[index] === 0;
      if (calm && position > 6 && position < RACE_FINISH - 12 && randomInt(1000) < 45) {
        const roll = randomInt(4);
        if (roll === 0) {
          boost[index] = 4;
          events.push({ tick, runner: index, type: "turbo" });
        } else if (roll === 1) {
          slow[index] = 3;
          events.push({ tick, runner: index, type: "banana" });
        } else if (roll === 2) {
          const good = randomInt(2) === 0;
          if (good) boost[index] = 3;
          else slow[index] = 2;
          events.push({ tick, runner: index, type: good ? "beer-good" : "beer-bad" });
        } else {
          slow[index] = 1;
          events.push({ tick, runner: index, type: "stumble" });
        }
      }
      if (!sprinted[index] && position >= RACE_FINISH - 25 && calm && randomInt(100) < 18) {
        sprinted[index] = true;
        boost[index] = 3;
        events.push({ tick, runner: index, type: "sprint" });
      }
      positions[index] = Math.min(RACE_FINISH, Math.round((position + step) * 10) / 10);
    }
    ticks.push(positions.slice());
    const finished = runners.filter((_, index) => positions[index]! >= RACE_FINISH);
    if (finished.length) {
      const winner = finished[randomInt(finished.length)]!;
      const last = positions.map((value, index) =>
        runners[index] === winner ? RACE_FINISH : Math.min(value, RACE_FINISH - 1.2),
      );
      ticks[ticks.length - 1] = last;
      return { winner, ticks, events, order: finishOrder(runners, last, winner) };
    }
  }
  const winner = runners[randomInt(runners.length)]!;
  const last = runners.map(runner => (runner === winner ? RACE_FINISH : RACE_FINISH - 3));
  ticks.push(last);
  return { winner, ticks, events, order: finishOrder(runners, last, winner) };
}

/** Kolejność na mecie: zwycięzca, potem wg pozycji; remisy rozstrzyga los. */
function finishOrder(runners: string[], last: number[], winner: string): string[] {
  const shuffled = runners.map((id, index) => ({ id, position: last[index]!, luck: randomInt(1_000_000) }));
  shuffled.sort((a, b) => (a.id === winner ? -1 : b.id === winner ? 1 : b.position - a.position || a.luck - b.luck));
  return shuffled.map(row => row.id);
}

export class RaceGame {
  constructor(
    private readonly table: string,
    private readonly casino: Casino,
  ) {}

  private async round(scope: string, create: boolean): Promise<string> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: raceRoundKey(scope) }));
    if (found.Item) return found.Item.roundId as string;
    if (!create) return "none";
    await client
      .send(
        new PutCommand({
          TableName: this.table,
          Item: { ...raceRoundKey(scope), kind: "RROUND", roundId: randomUUID() },
          ConditionExpression: "attribute_not_exists(SK)",
        }),
      )
      .catch(() => {});
    const again = await client.send(new GetCommand({ TableName: this.table, Key: raceRoundKey(scope) }));
    return again.Item!.roundId as string;
  }

  private async bets(scope: string, roundId: string) {
    const page = await client.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": PK, ":sk": `RBET#${scope}#${roundId}#` },
      }),
    );
    // stare zakłady (jeden biegacz na osobę) czytamy jako listę z jednym zakładem
    return (
      (page.Items ?? []) as {
        SK: string;
        memberId: string;
        ready: boolean;
        bets?: RaceBet[];
        runnerId?: string;
        amount?: number;
        betKind?: "win" | "podium";
      }[]
    ).map(row => ({
      SK: row.SK,
      memberId: row.memberId,
      ready: Boolean(row.ready),
      bets:
        row.bets ??
        (row.runnerId ? [{ runnerId: row.runnerId, amount: row.amount ?? 0, kind: row.betKind ?? "win" }] : []),
    }));
  }

  async state(scope: string, memberIds: string[], actorId: string) {
    const roundItem = await client.send(new GetCommand({ TableName: this.table, Key: raceRoundKey(scope) }));
    const roundId = (roundItem.Item?.roundId as string | undefined) ?? "none";
    const launchAt = (roundItem.Item?.launchAt as number | undefined) ?? null;
    const [bets, races, chips] = await Promise.all([
      this.bets(scope, roundId),
      client.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
          ExpressionAttributeValues: { ":pk": PK, ":sk": `RACE#${scope}#` },
          ScanIndexForward: false,
          Limit: 10,
        }),
      ),
      this.casino.table_(scope, memberIds, actorId),
    ]);
    const allowed = new Set(memberIds);
    return {
      now: Date.now(),
      launchAt,
      runners: memberIds,
      players: chips.players,
      bets: bets
        .filter(row => allowed.has(row.memberId))
        .map(({ memberId, ready, bets: placed }) => ({
          memberId,
          ready,
          bets: placed,
          total: placed.reduce((sum, bet) => sum + bet.amount, 0),
        })),
      races: ((races.Items ?? []) as Race[]).map(({ id, at, runners, winner, ticks, events, order, results }) => ({
        id,
        at,
        runners,
        winner,
        ticks,
        events: events ?? [],
        order: order ?? [winner, ...runners.filter(runner => runner !== winner)],
        results,
      })),
    };
  }

  /** Jeden zakład na osobę: na kogo i ile. Żetony blokowane od razu, zmiana zakładu cofa „Gotowy”. */
  /** Zastępuje wszystkie moje zakłady w rundzie; różnica żetonów schodzi albo wraca od razu, „Gotowy” się cofa. */
  async setBets(scope: string, actorId: string, bets: RaceBet[], memberIds: string[]): Promise<void> {
    const seen = new Set<string>();
    for (const bet of bets) {
      const key = `${bet.kind}:${bet.runnerId}`;
      if (!memberIds.includes(bet.runnerId) || seen.has(key))
        throw Object.assign(new Error("invalid_bet"), { code: "invalid_bet" });
      if (bet.kind === "podium" && memberIds.length < 4)
        throw Object.assign(new Error("invalid_bet"), { code: "invalid_bet" });
      seen.add(key);
    }
    const roundId = await this.round(scope, true);
    const previous = await client.send(
      new GetCommand({ TableName: this.table, Key: raceBetKey(scope, roundId, actorId) }),
    );
    const before = previous.Item
      ? ((previous.Item.bets as RaceBet[] | undefined) ?? [
          { runnerId: previous.Item.runnerId as string, amount: previous.Item.amount as number, kind: "win" as const },
        ])
      : [];
    const total = bets.reduce((sum, bet) => sum + bet.amount, 0);
    await swapStake({
      table: this.table,
      chips: await this.casino.ensure(scope, actorId),
      bet: raceBetKey(scope, roundId, actorId),
      previous: previous.Item,
      oldTotal: before.reduce((sum, bet) => sum + (bet.amount ?? 0), 0),
      total,
      item: bets.length ? { kind: "RBET", memberId: actorId, bets, ready: false } : null,
      round: { key: raceRoundKey(scope), condition: "roundId = :round", values: { ":round": roundId } },
    });
  }

  async ready(scope: string, actorId: string, ready: boolean): Promise<void> {
    const roundId = await this.round(scope, true);
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: raceBetKey(scope, roundId, actorId),
          UpdateExpression: "SET ready = :ready",
          ConditionExpression: "attribute_exists(SK)",
          ExpressionAttributeValues: { ":ready": ready },
        }),
      );
    } catch {
      throw Object.assign(new Error("no_bets"), { code: "no_bets" });
    }
  }

  /** Start biegu z poczekalnią dla osób przy stole bez zakładu. */
  async lobby(scope: string, memberIds: string[], present: string[]): Promise<Tick> {
    const found = await client.send(new GetCommand({ TableName: this.table, Key: raceRoundKey(scope) }));
    if (!found.Item) return { changed: false, wakeAt: null };
    const roundId = found.Item.roundId as string;
    const current = (found.Item.launchAt as number | undefined) ?? null;
    const bets = await this.bets(scope, roundId);
    const decision = decide(
      bets.map(row => ({ memberId: row.memberId, ready: row.ready })),
      present,
      current,
    );
    if (!decision.start) {
      if (decision.launchAt === current) return { changed: false, wakeAt: current };
      const saved = await client
        .send(
          new UpdateCommand({
            TableName: this.table,
            Key: raceRoundKey(scope),
            UpdateExpression: decision.launchAt === null ? "REMOVE launchAt" : "SET launchAt = :at",
            ConditionExpression: "roundId = :round",
            ExpressionAttributeValues:
              decision.launchAt === null ? { ":round": roundId } : { ":at": decision.launchAt, ":round": roundId },
          }),
        )
        .then(() => true)
        .catch(() => false);
      return { changed: saved, wakeAt: decision.launchAt };
    }
    try {
      await client.send(
        new UpdateCommand({
          TableName: this.table,
          Key: raceRoundKey(scope),
          UpdateExpression: "SET roundId = :next REMOVE launchAt",
          ConditionExpression: "roundId = :current",
          ExpressionAttributeValues: { ":next": randomUUID(), ":current": roundId },
        }),
      );
    } catch {
      return { changed: false, wakeAt: null };
    }
    const runners = memberIds;
    const { winner, ticks, events, order } = simulateRace(runners);
    const results: Race["results"] = [];
    for (const row of bets) {
      // zakład bez „Gotowy” nie gra: żetony wracają
      if (!row.ready) {
        await this.casino
          .adjust(
            scope,
            row.memberId,
            row.bets.reduce((sum, bet) => sum + bet.amount, 0),
          )
          .catch(() => {});
        await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: row.SK } }));
        continue;
      }
      const lines = row.bets.map(bet => ({ ...bet, returned: racePayout(bet.kind, bet.runnerId, bet.amount, order) }));
      const staked = lines.reduce((sum, bet) => sum + bet.amount, 0);
      const returned = lines.reduce((sum, bet) => sum + bet.returned, 0);
      results.push({ memberId: row.memberId, staked, returned, bets: lines });
      await this.casino.settle(scope, row.memberId, staked, returned);
      await client.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: row.SK } }));
    }
    const at = new Date().toISOString();
    const id = `${at}_${randomUUID()}`;
    await client.send(
      new PutCommand({
        TableName: this.table,
        Item: { PK, SK: `RACE#${scope}#${id}`, kind: "RACE", id, at, runners, winner, ticks, events, order, results },
      }),
    );
    return { changed: true, wakeAt: null };
  }
}
