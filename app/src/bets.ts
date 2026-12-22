export const CHIPS = [10, 50, 100, 500] as const;
export const DEFAULT_CHIP = 50;
export const UNDO_LIMIT = 100;

export type BetBook<T> = { bets: T; past: T[]; dirty: boolean };

export const newBook = <T>(bets: T): BetBook<T> => ({ bets, past: [], dirty: false });

export const placeBook = <T>(book: BetBook<T>, bets: T): BetBook<T> => ({
  bets,
  past: [...book.past, book.bets].slice(-UNDO_LIMIT),
  dirty: true,
});

export const undoBook = <T>(book: BetBook<T>): BetBook<T> =>
  book.past.length === 0 ? book : { bets: book.past[book.past.length - 1]!, past: book.past.slice(0, -1), dirty: true };

export function settleBook<T>(book: BetBook<T>, server: T, same: (a: T, b: T) => boolean): BetBook<T> {
  if (book.dirty || same(book.bets, server)) return book;
  return newBook(server);
}

export type Stakes<B> = ReadonlyMap<string, B>;

export const totalOf = <B extends { amount: number }>(bets: Stakes<B>): number =>
  [...bets.values()].reduce((sum, bet) => sum + bet.amount, 0);

export function sameStakes<B extends { amount: number }>(a: Stakes<B>, b: Stakes<B>): boolean {
  return a.size === b.size && [...a].every(([key, bet]) => b.get(key)?.amount === bet.amount);
}

export function addStake<B extends { amount: number }>(bets: Stakes<B>, key: string, bet: B): Stakes<B> {
  return new Map(bets).set(key, { ...bet, amount: (bets.get(key)?.amount ?? 0) + bet.amount });
}

export function dropStake<B>(bets: Stakes<B>, key: string): Stakes<B> {
  const next = new Map(bets);
  next.delete(key);
  return next;
}

export function tokensFor(amount: number, limit = 5): number[] {
  const tokens: number[] = [];
  let rest = amount;
  for (const value of [...CHIPS].reverse()) {
    while (rest >= value && tokens.length < limit) {
      tokens.push(value);
      rest -= value;
    }
  }
  return tokens;
}

export const shortAmount = (amount: number) =>
  amount >= 1000 ? `${(amount / 1000).toFixed(amount % 1000 === 0 ? 0 : 1)}k` : `${amount}`;
