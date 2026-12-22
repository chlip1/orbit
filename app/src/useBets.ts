import { useCallback, useEffect, useRef, useState } from "react";
import { newBook, placeBook, settleBook, undoBook, type BetBook } from "./bets";

const SAVE_DELAY_MS = 300;

export function useBets<T, S>({
  empty,
  same,
  save,
  onSaved,
  onError,
}: {
  empty: T;
  same: (a: T, b: T) => boolean;
  save: (bets: T) => Promise<S>;
  onSaved: (state: S) => void;
  onError: (cause: unknown) => void;
}) {
  const [book, setBook] = useState<BetBook<T>>(() => newBook(empty));
  const [saving, setSaving] = useState(false);
  const current = useRef(book);
  const server = useRef(empty);
  const version = useRef(0);
  const latest = useRef({ save, onSaved, onError });
  latest.current = { save, onSaved, onError };

  const apply = useCallback((next: BetBook<T>) => {
    current.current = next;
    setBook(next);
  }, []);

  const edit = useCallback(
    (next: BetBook<T>) => {
      version.current += 1;
      apply(next);
    },
    [apply],
  );

  const settle = useCallback(
    (bets: T) => {
      server.current = bets;
      apply(settleBook(current.current, bets, same));
    },
    [apply, same],
  );

  useEffect(() => {
    if (!book.dirty || saving) return;
    const timer = window.setTimeout(async () => {
      const sent = version.current;
      setSaving(true);
      try {
        const state = await latest.current.save(current.current.bets);
        if (version.current === sent) apply({ ...current.current, dirty: false });
        latest.current.onSaved(state);
      } catch (cause) {
        apply(newBook(server.current));
        latest.current.onError(cause);
      }
      setSaving(false);
    }, SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [book, saving, apply]);

  return {
    bets: book.bets,
    dirty: book.dirty,
    canUndo: book.past.length > 0,
    settle,
    place: (bets: T) => edit(placeBook(current.current, bets)),
    undo: () => edit(undoBook(current.current)),
    touch: () => edit({ ...current.current, dirty: true }),
  };
}
