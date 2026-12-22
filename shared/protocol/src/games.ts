import type { Category } from "./ledger";

export type CasinoBet = {
  type: "straight" | "red" | "black" | "even" | "odd" | "low" | "high" | "dozen" | "column" | "numbers";
  value?: number;
  numbers?: number[];
  amount: number;
};
export type CasinoTable = {
  present?: string[];
  launchAt?: number | null;
  now?: number;
  roundId: string;
  admin: boolean;
  players: {
    memberId: string;
    balance: number;
    wagered: number;
    won: number;
    spins: number;
    biggestWin: number;
    lastBailout: string | null;
  }[];
  bets: { memberId: string; bets: CasinoBet[]; total: number; ready: boolean }[];
  spins: {
    id: string;
    at: string;
    number: number;
    results: { memberId: string; staked: number; returned: number }[];
  }[];
};

export type RaceBet = { runnerId: string; kind: "win" | "podium"; amount: number };

export type RaceState = {
  present?: string[];
  launchAt?: number | null;
  now?: number;
  runners: string[];
  players: CasinoTable["players"];
  bets: { memberId: string; bets: RaceBet[]; total: number; ready: boolean }[];
  races: {
    id: string;
    at: string;
    runners: string[];
    winner: string;
    ticks: number[][];
    events: { tick: number; runner: number; type: string }[];
    order: string[];
    results: { memberId: string; staked: number; returned: number; bets?: (RaceBet & { returned: number })[] }[];
  }[];
};

export type RocketState = {
  now: number;
  k: number;
  phase: "betting" | "flying";
  roundId: string;
  launchAt?: number | null;
  startAt: number | null;
  hash: string | null;
  players: CasinoTable["players"];
  bets: {
    memberId: string;
    amount: number;
    auto: number | null;
    ready: boolean;
    cashout: number | null;
    returned: number | null;
  }[];
  history: number[];
  last: {
    id: string;
    crash: number;
    at: string;
    seed: string;
    hash: string;
    results: { memberId: string; amount: number; cashout: number | null; returned: number }[];
  } | null;
  present?: string[];
};

export type BjHand = {
  cards: number[];
  bet: number;
  doubled: boolean;
  done: boolean;
  fromSplit: boolean;
  total: number;
};
export type BjResultHand = {
  cards: number[];
  bet: number;
  total: number;
  outcome: "blackjack" | "win" | "push" | "lose" | "bust";
  returned: number;
};
export type BlackjackState = {
  now: number;
  version: number;
  phase: "betting" | "playing";
  roundId: string;
  launchAt?: number | null;
  shoeLeft: number;
  shoeSize: number;
  players: CasinoTable["players"];
  seats: { memberId: string; bet: number; ready: boolean; hands: BjHand[] }[];
  dealer: (number | null)[];
  dealerTotal: number;
  turn: { seat: number; hand: number } | null;
  deadline: number | null;
  last: {
    id: string;
    dealer: number[];
    dealerTotal: number;
    seats: { memberId: string; hands: BjResultHand[]; staked: number; returned: number }[];
  } | null;
  present?: string[];
};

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
export type WheelState = { now: number; spins: WheelSpin[]; present?: string[] };

export type TripItem = {
  time: string;
  title: string;
  kind: string;
  place?: string;
  dest?: string;
  mode?: string;
  price?: { low: number; high: number };
  note?: string;
};
export type Trip = {
  title: string;
  from: string;
  to: string;
  lodging: { label: string; address: string; maps: string };
  intro: string;
  map: { embed: string; full: string };
  days: { date: string; label: string; theme: string; items: TripItem[] }[];
  budget: { name: string; low: number; high: number }[];
  budgetNote: string;
  tips: { title: string; text: string }[];
  sources: { title: string; url: string }[];
};

export type BlackjackAction = "hit" | "stand" | "double" | "split";

export type WheelBill = { title: string; amountCents: number; receiptKey: string; category: Category };
