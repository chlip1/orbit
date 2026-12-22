import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTableFeed } from "../live";
import { api, errorMessage, type BjResultHand, type BlackjackState } from "../api";
import { sfx, unlock } from "../sfx";
import { useStore } from "../store";
import { LobbyBanner, TablePresence } from "../TablePresence";
import { Avatar } from "../ui";
import { Icon } from "../design/Icon";

/**
 * Blackjack przy wspólnym stole: każdy gra swoją ręką przeciw krupierowi.
 * But z 6 talii, krupier dobiera do 16 i stoi na 17, blackjack 3:2, podwojenie i jedno rozdzielenie pary.
 * Gracze ruszają się po kolei, 30 s na ruch; zakryta karta krupiera odkrywa się na końcu.
 */

const CHIPS = [10, 50, 100, 500];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["♠", "♥", "♦", "♣"];
const OUTCOME: Record<BjResultHand["outcome"], string> = {
  blackjack: "Blackjack!",
  win: "Wygrana",
  push: "Remis",
  lose: "Przegrana",
  bust: "Fura",
};

export function PlayingCard({ code, index = 0, small = false }: { code: number | null; index?: number; small?: boolean }) {
  const hidden = code === null;
  const rank = hidden ? "" : RANKS[code % 13]!;
  const suit = hidden ? "" : SUITS[Math.floor(code / 13) % 4]!;
  const red = !hidden && (suit === "♥" || suit === "♦");
  return (
    <span className={`card${small ? " card-small" : ""}${hidden ? " card-back" : ""}${red ? " card-red" : ""}`} style={{ "--i": index } as CSSProperties}>
      {!hidden && (
        <>
          <span className="card-corner">
            {rank}
            <br />
            {suit}
          </span>
          <span className="card-pip">{suit}</span>
          <span className="card-corner card-corner-bottom">
            {rank}
            <br />
            {suit}
          </span>
        </>
      )}
    </span>
  );
}

function Hand({ cards, total, small }: { cards: (number | null)[]; total?: number; small?: boolean }) {
  return (
    <span className="bj-hand">
      <span className="bj-cards">
        {cards.map((code, index) => (
          <PlayingCard key={`${index}-${code ?? "x"}`} code={code} index={index} small={small} />
        ))}
      </span>
      {total !== undefined && total > 0 && <span className={`bj-total${total > 21 ? " bj-total-bust" : total === 21 ? " bj-total-21" : ""}`}>{total}</span>}
    </span>
  );
}

export function Blackjack({ scope, onBack }: { scope: string; onBack: () => void }) {
  const { me, memberById } = useStore();
  const [state, setState] = useState<BlackjackState | null>(null);
  const [present, setPresent] = useState<string[] | undefined>(undefined);
  const [amount, setAmount] = useState(0);
  const [chip, setChip] = useState(CHIPS[1]!);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BlackjackState["last"]>(null);
  const [now, setNow] = useState(Date.now());
  const offset = useRef(0);
  const seenLast = useRef<string | null | undefined>(undefined);
  const cardCount = useRef(0);
  const playingRef = useRef(false);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  const sync = useCallback(
    (next: BlackjackState) => {
      offset.current = next.now - Date.now();
      if (next.present) setPresent(next.present);
      setState(next);
      playingRef.current = next.phase === "playing";
      // dźwięk rozdawania przy każdej nowej karcie na stole
      const cards = next.dealer.length + next.seats.reduce((sum, seat) => sum + seat.hands.reduce((count, hand) => count + hand.cards.length, 0), 0);
      if (cards > cardCount.current) for (let index = 0; index < Math.min(4, cards - cardCount.current); index++) window.setTimeout(() => sfx.card(), index * 120);
      cardCount.current = cards;
      const lastId = next.last?.id ?? null;
      if (seenLast.current === undefined) seenLast.current = lastId;
      else if (lastId && lastId !== seenLast.current) {
        seenLast.current = lastId;
        const mine = next.last!.seats.find(seat => seat.memberId === me?.id);
        if (mine) {
          window.setTimeout(() => {
            (mine.returned > mine.staked ? sfx.win : mine.returned < mine.staked ? sfx.lose : sfx.chip)();
            setResult(next.last);
          }, 1400);
        }
      }
      if (!dirtyRef.current) setAmount(next.seats.find(seat => seat.memberId === me?.id)?.bet ?? 0);
    },
    [me?.id],
  );

  useTableFeed({
    scope,
    game: "blackjack",
    load: checkIn => api.blackjack(scope, checkIn),
    onData: sync,
    onError: cause => setError(errorMessage(cause)),
    interval: () => (playingRef.current ? 700 : 1500),
    liveInterval: () => (playingRef.current ? 5000 : 15_000),
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      setError(null);
      try {
        sync(await api.bjBet(scope, amount));
      } catch (cause) {
        setError(errorMessage(cause));
      }
      setDirty(false);
      dirtyRef.current = false;
      setBusy(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dirty, amount, scope, sync]);

  const name = (id: string) => (id === me?.id ? "Ty" : memberById.get(id)?.name ?? "…");
  const myChips = state?.players.find(row => row.memberId === me?.id);
  const mySeat = state?.seats.find(seat => seat.memberId === me?.id);
  const available = (myChips?.balance ?? 0) + (mySeat?.bet ?? 0);
  const playing = state?.phase === "playing";
  const turnSeat = playing && state?.turn ? state.seats[state.turn.seat] : null;
  const myTurn = Boolean(turnSeat && turnSeat.memberId === me?.id);
  const myHand = myTurn && state?.turn ? turnSeat!.hands[state.turn.hand] : null;
  const secondsLeft = state?.deadline ? Math.max(0, Math.ceil((state.deadline - (now + offset.current)) / 1000)) : null;
  const canDouble = Boolean(myHand && myHand.cards.length === 2 && (myChips?.balance ?? 0) >= myHand.bet);
  const canSplit = Boolean(
    myHand &&
      turnSeat!.hands.length === 1 &&
      myHand.cards.length === 2 &&
      Math.min(10, (myHand.cards[0]! % 13) + 1) === Math.min(10, (myHand.cards[1]! % 13) + 1) &&
      (myChips?.balance ?? 0) >= myHand.bet,
  );

  async function act(action: "hit" | "stand" | "double" | "split") {
    unlock();
    setBusy(true);
    setError(null);
    try {
      sync(await api.bjAction(scope, action));
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  async function ready() {
    unlock();
    setBusy(true);
    try {
      sync(await api.bjReady(scope, !(mySeat?.ready ?? false)));
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  function addChip() {
    unlock();
    if (amount + chip > available) {
      setError("Nie masz tylu żetonów.");
      return;
    }
    sfx.chip();
    setError(null);
    setAmount(amount + chip);
    setDirty(true);
  }

  const last = !playing ? state?.last : null;
  const dealerCards = playing ? state!.dealer : last ? last.dealer : [];
  const dealerTotal = playing ? state!.dealerTotal : last ? last.dealerTotal : 0;
  const seats = playing || !last ? state?.seats ?? [] : last.seats.map(seat => ({ memberId: seat.memberId, bet: seat.staked, ready: false, hands: seat.hands.map(hand => ({ ...hand, doubled: false, done: true, fromSplit: false })) }));
  const myResult = result?.seats.find(seat => seat.memberId === me?.id);

  return (
    <div className="page page-game bj" onPointerDown={unlock}>
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>

      <TablePresence scope={scope} game="blackjack" present={present} ready={(state?.seats ?? []).filter(seat => seat.ready).map(seat => seat.memberId)} />

      <LobbyBanner launchAt={state?.phase === "betting" ? state?.launchAt : null} now={state?.now} present={present} bettors={state?.phase === "betting" ? state.seats : []} />
      <section className="bj-table">
        <div className="bj-head">
          <h2>Blackjack</h2>
          <span className="casino-chips">
            <span className="token-mini" aria-hidden="true" />
            {myChips?.balance ?? "…"}
          </span>
        </div>

        <div className="bj-shoe" aria-label={`W bucie ${state?.shoeLeft ?? 0} kart`}>
          <span className="bj-shoe-cards" aria-hidden="true">
            <PlayingCard code={null} small />
          </span>
          <small>{state ? Math.round((state.shoeLeft / state.shoeSize) * 100) : 100}% buta</small>
        </div>

        <div className="bj-dealer">
          <span className="bj-role">Krupier</span>
          {dealerCards.length ? <Hand cards={dealerCards} total={dealerTotal} /> : <span className="bj-empty-hand">Czeka na zakłady</span>}
        </div>

        <svg className="bj-arc" viewBox="0 0 400 70" aria-hidden="true">
          <path id="bj-arc-path" d="M20 10 Q200 70 380 10" fill="none" />
          <text>
            <textPath href="#bj-arc-path" startOffset="50%" textAnchor="middle" className="bj-arc-text">
              BLACKJACK PŁACI 3 DO 2
            </textPath>
          </text>
          <path id="bj-arc-path-2" d="M50 28 Q200 82 350 28" fill="none" />
          <text>
            <textPath href="#bj-arc-path-2" startOffset="50%" textAnchor="middle" className="bj-arc-sub">
              KRUPIER DOBIERA DO 16 I STOI NA 17
            </textPath>
          </text>
        </svg>

        <div className="bj-seats">
          {seats.length === 0 && <p className="bj-empty-hand">Nikt jeszcze nie siedzi przy stole.</p>}
          {seats.map((seat, seatIndex) => {
            const active = playing && state?.turn?.seat === seatIndex;
            const lastSeat = !playing && last ? last.seats.find(item => item.memberId === seat.memberId) : null;
            return (
              <div key={seat.memberId} className={`bj-seat${active ? " bj-seat-active" : ""}${seat.memberId === me?.id ? " bj-seat-me" : ""}`}>
                <div className="bj-seat-head">
                  <Avatar member={memberById.get(seat.memberId)} size={26} />
                  <span className="bj-seat-name">{name(seat.memberId)}</span>
                  <span className="bj-bet">{seat.bet}</span>
                </div>
                {seat.hands.length ? (
                  seat.hands.map((hand, handIndex) => (
                    <div key={handIndex} className={`bj-seat-hand${active && state?.turn?.hand === handIndex ? " bj-hand-active" : ""}`}>
                      <Hand cards={hand.cards} total={hand.total} small />
                      {hand.doubled && <span className="bj-tag">×2</span>}
                      {lastSeat?.hands[handIndex] && <span className={`bj-outcome bj-${lastSeat.hands[handIndex]!.outcome}`}>{OUTCOME[lastSeat.hands[handIndex]!.outcome]}</span>}
                    </div>
                  ))
                ) : (
                  <span className="bj-seat-status">{seat.ready ? "gotowy" : "obstawia"}</span>
                )}
                {active && secondsLeft !== null && (
                  <span className="bj-timer" style={{ "--p": `${(secondsLeft / 30) * 100}%` } as CSSProperties}>
                    {secondsLeft}s
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {myTurn && (
          <div className="bj-actions">
            <button type="button" className="bj-action bj-hit" onClick={() => act("hit")} disabled={busy}>
              Dobierz
            </button>
            <button type="button" className="bj-action bj-stand" onClick={() => act("stand")} disabled={busy}>
              Stój
            </button>
            <button type="button" className="bj-action" onClick={() => act("double")} disabled={busy || !canDouble}>
              Podwój
            </button>
            <button type="button" className="bj-action" onClick={() => act("split")} disabled={busy || !canSplit}>
              Rozdziel
            </button>
          </div>
        )}
        {playing && !myTurn && (
          <p className="bj-status">{turnSeat ? `Ruch: ${name(turnSeat.memberId)}${secondsLeft !== null ? ` (${secondsLeft} s)` : ""}` : "Krupier odkrywa karty…"}</p>
        )}
        {!playing && mySeat && !dirty && (
          <button type="button" className={mySeat.ready ? "spin-button spin-button-ready" : "spin-button"} onClick={ready} disabled={busy}>
            {mySeat.ready ? "Gotowy ✓  (stuknij, żeby cofnąć)" : "Gotowy, rozdawaj"}
          </button>
        )}
      </section>

      {!playing && (
        <section className="casino-betting">
          <div className="race-bet">
            <span>
              Stawka na rozdanie <strong>{amount}</strong>
              {dirty || busy ? " (kładę…)" : ""}
            </span>
            <span className="race-bet-actions">
              <button
                type="button"
                className="btn small"
                disabled={amount === 0}
                onClick={() => {
                  setAmount(0);
                  setDirty(true);
                }}
              >
                Wstań
              </button>
              <button type="button" className="btn small primary" onClick={addChip}>
                +{chip}
              </button>
            </span>
          </div>
          <div className="chip-picker" role="radiogroup" aria-label="Wartość żetonu">
            {CHIPS.map(value => (
              <button
                type="button"
                key={value}
                role="radio"
                aria-checked={chip === value}
                className={chip === value ? `token token-${value} token-on` : `token token-${value}`}
                onClick={() => setChip(value)}
              >
                <span>{value}</span>
              </button>
            ))}
          </div>
          <p className="hint hint-small">Każdy gra swoją ręką przeciw krupierowi. Rozdanie rusza, gdy wszyscy przy stole klikną „Gotowy”, a najpóźniej 15 s po pierwszym „Gotowy”. Kogo nie ma przy stole, za tego krupier stoi po 5 s.</p>
        </section>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {result && myResult && (
        <div className="race-result" role="dialog" aria-modal="true" aria-label="Wynik rozdania">
          <div className="race-result-card">
            <p className="race-result-kicker">{myResult.returned > myResult.staked ? "Wygrana!" : myResult.returned === myResult.staked ? "Remis" : "Krupier bierze"}</p>
            <div className="bj-result-dealer">
              <span className="bj-role">Krupier: {result.dealerTotal > 21 ? `fura (${result.dealerTotal})` : result.dealerTotal}</span>
              <Hand cards={result.dealer} small />
            </div>
            <p className={myResult.returned > myResult.staked ? "race-result-net race-result-win" : "race-result-net race-result-loss"}>
              {myResult.returned > myResult.staked ? `+${myResult.returned - myResult.staked} żetonów!` : myResult.returned === myResult.staked ? "Wychodzisz na zero" : `−${myResult.staked - myResult.returned} żetonów`}
            </p>
            <ul className="race-result-lines">
              {myResult.hands.map((hand, index) => (
                <li key={index} className={hand.returned > hand.bet ? "line-win" : hand.returned === hand.bet ? "" : "line-loss"}>
                  <span>
                    {OUTCOME[hand.outcome]} ({hand.total})
                  </span>
                  <strong>{hand.returned - hand.bet > 0 ? `+${hand.returned - hand.bet}` : hand.returned - hand.bet}</strong>
                </li>
              ))}
            </ul>
            <div className="race-result-others">
              {result.seats
                .filter(seat => seat.memberId !== me?.id)
                .map(seat => (
                  <span key={seat.memberId} className={seat.returned > seat.staked ? "line-win" : "line-loss"}>
                    {name(seat.memberId)} {seat.returned - seat.staked > 0 ? "+" : ""}
                    {seat.returned - seat.staked}
                  </span>
                ))}
            </div>
            <button type="button" className="spin-button" onClick={() => setResult(null)}>
              Następne rozdanie
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
