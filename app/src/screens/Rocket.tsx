import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useTableFeed } from "../live";
import { api, errorMessage, type RocketState } from "../api";
import { rocketEngine, sfx, unlock } from "../sfx";
import { useStore } from "../store";
import { LobbyBanner, TablePresence } from "../TablePresence";
import { Avatar, inkFor } from "../ui";
import { Icon } from "../design/Icon";

/**
 * Rakieta: wszyscy stawiają i klikają „Gotowy”, rakieta startuje, mnożnik rośnie (×e^(k·t)).
 * Kto kliknie „Wysiadam” przed wybuchem, bierze stawkę × mnożnik. Punkt wybuchu losuje serwer
 * przed startem (widać jego skrót), a po wybuchu pokazuje ziarno do sprawdzenia.
 */

const CHIPS = [10, 50, 100, 500];
const AUTOS: (number | null)[] = [null, 1.5, 2, 3, 5, 10];
const W = 400;
const H = 230;
const BOOM_MS = 2600;

const fmt = (value: number) => value.toFixed(2).replace(".", ",");
const tone = (m: number) => (m < 2 ? "white" : m < 5 ? "amber" : m < 10 ? "orange" : "hot");

export function Rocket({ scope, onBack }: { scope: string; onBack: () => void }) {
  const { me, memberById } = useStore();
  const [state, setState] = useState<RocketState | null>(null);
  const [present, setPresent] = useState<string[] | undefined>(undefined);
  const [amount, setAmount] = useState(0);
  const [auto, setAuto] = useState<number | null>(null);
  const [chip, setChip] = useState(CHIPS[1]!);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [boom, setBoom] = useState<{ crash: number; at: number } | null>(null);
  const [result, setResult] = useState<RocketState["last"] | null>(null);
  const offset = useRef(0);
  const seenLast = useRef<string | null | undefined>(undefined);
  const lastRound = useRef<string | null>(null);
  const flyingRef = useRef(false);
  const dirtyRef = useRef(false);
  const myRound = useRef<string | null>(null);
  dirtyRef.current = dirty;

  const serverNow = () => Date.now() + offset.current;

  // wybuch pokazujemy raz na rundę: z sygnału na żywo (od razu) albo ze świeżego stanu (zapas)
  const exploded = useRef<{ round: string | null; at: number }>({ round: null, at: 0 });
  const explode = useCallback((round: string | null, crash: number) => {
    if (round && exploded.current.round === round) return exploded.current.at;
    const at = Date.now();
    exploded.current = { round, at };
    rocketEngine.stop();
    sfx.boom();
    setBoom({ crash, at });
    window.setTimeout(() => setBoom(current => (current?.at === at ? null : current)), BOOM_MS);
    return at;
  }, []);

  const sync = useCallback(
    (next: RocketState) => {
      offset.current = next.now - Date.now();
      if (next.present) setPresent(next.present);
      setState(next);
      flyingRef.current = next.phase === "flying";
      if (next.bets.some(bet => bet.memberId === me?.id)) myRound.current = next.roundId;
      const lastId = next.last?.id ?? null;
      if (seenLast.current === undefined) {
        seenLast.current = lastId;
      } else if (lastId && lastId !== seenLast.current) {
        seenLast.current = lastId;
        // wybuch (jeśli sygnał na żywo go nie pokazał wcześniej), potem okno z wynikiem, jeśli grałem
        const shownAt = explode(lastRound.current, next.last!.crash);
        const played = next.last!.results.some(row => row.memberId === me?.id);
        if (played) window.setTimeout(() => setResult(next.last), Math.max(0, shownAt + BOOM_MS - Date.now()));
      }
      if (next.phase === "flying" && lastRound.current !== next.roundId) {
        lastRound.current = next.roundId;
        rocketEngine.start();
      }
      if (!dirtyRef.current) {
        const mine = next.bets.find(bet => bet.memberId === me?.id);
        setAmount(mine?.amount ?? 0);
        setAuto(mine?.auto ?? null);
      }
    },
    [me?.id, explode],
  );

  // stan stołu: od razu po każdej zmianie (połączenie na żywo), zapasowo w locie co 0,4 s, przy zakładach co 1 s, przy pustym stole co 4 s
  const betsRef = useRef(0);
  betsRef.current = state?.bets.length ?? 0;
  useTableFeed({
    scope,
    game: "rocket",
    load: checkIn => api.rocket(scope, checkIn),
    onData: sync,
    onError: cause => setError(errorMessage(cause)),
    onSignal: message => {
      if (message.crash && flyingRef.current && message.crash.roundId === lastRound.current) explode(message.crash.roundId, message.crash.crash);
    },
    interval: () => (flyingRef.current ? 400 : betsRef.current ? 1000 : 4000),
    liveInterval: () => (flyingRef.current ? 2000 : 15_000),
  });
  useEffect(() => () => rocketEngine.stop(), []);

  // zegar animacji
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      setNow(Date.now());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // zakład idzie na serwer pół sekundy po ostatniej zmianie
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      setError(null);
      try {
        sync(await api.rocketBet(scope, amount, auto));
      } catch (cause) {
        setError(errorMessage(cause));
      }
      setDirty(false);
      dirtyRef.current = false;
      setBusy(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dirty, amount, auto, scope, sync]);

  void now;
  const flying = state?.phase === "flying" && !boom;
  const elapsed = flying && state?.startAt ? serverNow() - state.startAt : 0;
  const countdown = flying && elapsed < 0 ? Math.ceil(-elapsed / 1000) : null;
  const k = state?.k ?? 0.15;
  const multiplier = boom ? boom.crash : flying && elapsed > 0 ? Math.floor(100 * Math.exp((k * elapsed) / 1000)) / 100 : 1;
  useEffect(() => {
    if (flying && elapsed > 0) rocketEngine.update(multiplier);
  }, [flying, elapsed, multiplier]);

  const myChips = state?.players.find(row => row.memberId === me?.id);
  const myBet = state?.bets.find(bet => bet.memberId === me?.id);
  const available = (myChips?.balance ?? 0) + (myBet?.amount ?? 0);
  const inRocket = Boolean(flying && myBet && myBet.cashout === null && !(myBet.auto && myBet.auto <= multiplier));
  const name = (id: string) => (id === me?.id ? "Ty" : memberById.get(id)?.name ?? "…");

  // krzywa lotu i skala osi
  const t = Math.max(0, boom ? Math.log(boom.crash) / k : elapsed / 1000);
  const tMax = Math.max(8, t * 1.18);
  const mMax = Math.max(2, multiplier * 1.25);
  const px = (time: number) => (time / tMax) * W;
  const py = (m: number) => H - ((m - 1) / (mMax - 1)) * (H - 16);
  const points = Array.from({ length: 48 }, (_, index) => {
    const time = (t * index) / 47;
    return [px(time), py(Math.exp(k * time))] as const;
  });
  const path = `M0 ${H} ${points.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")}`;
  const tip = points[points.length - 1]!;
  const before = points[points.length - 4] ?? [0, H];
  const angle = (Math.atan2(before[1] - tip[1], tip[0] - before[0]) * 180) / Math.PI;
  const grid = [1.5, 2, 3, 5, 10, 20, 50, 100, 250, 500].filter(value => value < mMax).slice(-4);

  async function ready() {
    unlock();
    setBusy(true);
    try {
      sync(await api.rocketReady(scope, !(myBet?.ready ?? false)));
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  async function cashout() {
    unlock();
    setBusy(true);
    try {
      sync(await api.rocketCashout(scope));
      sfx.cash();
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

  const cashedPins = (state?.bets ?? []).filter(bet => bet.cashout !== null);
  const autoPins = flying ? (state?.bets ?? []).filter(bet => bet.cashout === null && bet.auto && bet.auto <= multiplier) : [];
  const myResult = result?.results.find(row => row.memberId === me?.id);

  return (
    <div className="page page-game rocket" onPointerDown={unlock}>
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>

      <TablePresence scope={scope} game="rocket" present={present} ready={(state?.bets ?? []).filter(bet => bet.ready).map(bet => bet.memberId)} label="Na pokładzie" />

      <LobbyBanner launchAt={state?.phase === "betting" ? state?.launchAt : null} now={state?.now} present={present} bettors={state?.phase === "betting" ? state.bets : []} />
      <section className={`rocket-panel${boom ? " rocket-boom" : ""}${flying && multiplier >= 5 ? " rocket-shake" : ""}`}>
        <div className="panel-head">
          <h2>Rakieta</h2>
          <span className="casino-chips">
            <span className="token-mini" aria-hidden="true" />
            {myChips?.balance ?? "…"}
          </span>
        </div>

        <div className={`sky${flying && elapsed > 0 ? " sky-flying" : ""}`} style={{ "--speed": `${Math.max(0.25, 2.2 / Math.sqrt(multiplier))}s` } as CSSProperties}>
          <span className="stars stars-far" aria-hidden="true" />
          <span className="stars stars-near" aria-hidden="true" />

          <svg viewBox={`0 0 ${W} ${H}`} className="flight" aria-hidden="true">
            <defs>
              <linearGradient id="trail" x1="0" y1="1" x2="1" y2="0">
                <stop offset="0" stopColor="#ffb020" stopOpacity="0.2" />
                <stop offset="1" stopColor={boom ? "#ff3b3b" : "#ffb020"} />
              </linearGradient>
              <linearGradient id="trailFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={boom ? "#ff3b3b" : "#ffb020"} stopOpacity="0.28" />
                <stop offset="1" stopColor="#ffb020" stopOpacity="0" />
              </linearGradient>
            </defs>
            {grid.map(value => (
              <g key={value}>
                <line x1="0" x2={W} y1={py(value)} y2={py(value)} className="grid-line" />
                <text x="4" y={py(value) - 3} className="grid-label">
                  ×{value}
                </text>
              </g>
            ))}
            {(flying || boom) && t > 0 && (
              <>
                <path d={`${path} L${tip[0]} ${H} Z`} fill="url(#trailFill)" />
                <path d={path} fill="none" stroke="url(#trail)" strokeWidth="3.5" strokeLinecap="round" className="trail-line" />
              </>
            )}
          </svg>

          {(flying || boom) && t > 0 && (
            <>
              {[...cashedPins, ...autoPins].map(bet => {
                const m = bet.cashout ?? bet.auto!;
                const time = Math.log(m) / k;
                if (time > t) return null;
                return (
                  <span
                    key={bet.memberId}
                    className="cash-pin"
                    style={{ left: `${(px(time) / W) * 100}%`, top: `${(py(m) / H) * 100}%`, "--c": inkFor(bet.memberId) } as CSSProperties}
                  >
                    <Avatar member={memberById.get(bet.memberId)} size={20} />
                    <span>
                      {name(bet.memberId)} ×{fmt(m)}
                    </span>
                  </span>
                );
              })}
              {!boom ? (
                <span className="ship" style={{ left: `${(tip[0] / W) * 100}%`, top: `${(tip[1] / H) * 100}%`, "--angle": `${-angle}deg` } as CSSProperties}>
                  <svg viewBox="0 0 64 32" aria-hidden="true">
                    <path d="M4 16c6-5 10-6 14-6h22c9 0 16 3 22 6-6 3-13 6-22 6H18c-4 0-8-1-14-6Z" fill="#e8ebf2" />
                    <path d="M40 10c9 0 16 3 22 6-6 3-13 6-22 6Z" fill="#ff3b3b" />
                    <circle cx="36" cy="16" r="3.6" fill="#7aa2ff" stroke="#1d2433" strokeWidth="1.4" />
                    <path d="M18 10 10 3h8l8 7Zm0 12-8 7h8l8-7Z" fill="#ff3b3b" />
                  </svg>
                  <span className="flame" aria-hidden="true" />
                </span>
              ) : (
                <span className="explosion" style={{ left: `${(tip[0] / W) * 100}%`, top: `${(tip[1] / H) * 100}%` }} aria-hidden="true">
                  {Array.from({ length: 14 }, (_, index) => (
                    <i key={index} style={{ "--a": `${index * 25.7}deg`, "--d": `${40 + (index % 4) * 18}px` } as CSSProperties} />
                  ))}
                </span>
              )}
            </>
          )}

          <div className={`multiplier multiplier-${boom ? "boom" : tone(multiplier)}`} aria-live="off">
            {countdown !== null ? (
              <span key={countdown} className="launch-count">
                {countdown}
              </span>
            ) : boom ? (
              <>
                <small>BUM!</small>×{fmt(boom.crash)}
              </>
            ) : flying ? (
              <>×{fmt(multiplier)}</>
            ) : (
              <small>{state?.bets.length ? "Czekamy na gotowych" : "Obstawiajcie"}</small>
            )}
          </div>
        </div>

        {state?.history.length ? (
          <ol className="crash-history" aria-label="Ostatnie wybuchy">
            {state.history.map((crash, index) => (
              <li key={index} className={`crash-chip crash-${crash < 2 ? "low" : crash < 10 ? "mid" : "high"}`}>
                ×{fmt(crash)}
              </li>
            ))}
          </ol>
        ) : null}

        {inRocket && (
          <button type="button" className="cashout-button" onClick={cashout} disabled={busy}>
            <span>WYSIADAM</span>
            <strong>
              ×{fmt(multiplier)} (+{Math.floor((myBet?.amount ?? 0) * multiplier) - (myBet?.amount ?? 0)})
            </strong>
          </button>
        )}
        {flying && myBet && !inRocket && (
          <p className="rocket-note">
            {myBet.cashout !== null || (myBet.auto && myBet.auto <= multiplier)
              ? `Jesteś poza rakietą przy ×${fmt(myBet.cashout ?? myBet.auto!)}: +${Math.floor(myBet.amount * (myBet.cashout ?? myBet.auto!)) - myBet.amount} żetonów`
              : ""}
          </p>
        )}
        {flying && !myBet && <p className="rocket-note">Kibicujesz. Zagrasz w następnej rundzie.</p>}

        {state?.phase === "betting" && myBet && !dirty && (
          <button type="button" className={myBet.ready ? "spin-button spin-button-ready" : "spin-button"} onClick={ready} disabled={busy}>
            {myBet.ready ? "Gotowy ✓  (stuknij, żeby cofnąć)" : "Gotowy do startu"}
          </button>
        )}

        <p className="fair-note">
          {flying && state?.hash
            ? `Wynik wylosowany przed startem. Skrót: ${state.hash.slice(0, 16)}…`
            : state?.last
              ? `Ostatni wybuch ×${fmt(state.last.crash)}. Ziarno: ${state.last.seed.slice(0, 12)}… (sha256 z „ziarno:wynik” = skrót sprzed startu)`
              : "Punkt wybuchu losuje serwer przed startem i pokazuje jego skrót, więc nie da się go zmienić w locie."}
        </p>
      </section>

      <section className="casino-betting">
        <div className="race-bet">
          <span>
            Stawka <strong>{amount}</strong>
            {auto ? (
              <>
                , auto wysiadka przy <strong>×{fmt(auto)}</strong>
              </>
            ) : null}
            {dirty || busy ? " (kładę…)" : ""}
          </span>
          <span className="race-bet-actions">
            <button
              type="button"
              className="btn small"
              disabled={state?.phase !== "betting" || amount === 0}
              onClick={() => {
                setAmount(0);
                setDirty(true);
              }}
            >
              Wyczyść
            </button>
            <button type="button" className="btn small primary" disabled={state?.phase !== "betting"} onClick={addChip}>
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
        <div className="field">
          <span>Automatyczna wysiadka</span>
          <div className="chips">
            {AUTOS.map(value => (
              <button
                type="button"
                key={value ?? "off"}
                className={auto === value ? "chip on" : "chip"}
                disabled={state?.phase !== "betting"}
                onClick={() => {
                  setAuto(value);
                  if (amount > 0) setDirty(true);
                }}
              >
                {value ? `×${fmt(value)}` : "ręcznie"}
              </button>
            ))}
          </div>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="board-panel">
        <div className="panel-head">
          <h2>Załoga</h2>
        </div>
        {(state?.bets ?? []).length === 0 ? (
          <p className="empty">Nikt jeszcze nie wsiadł. Postaw żetony i kliknij „Gotowy do startu”.</p>
        ) : (
          <ul className="ledger">
            {(state?.bets ?? []).map(bet => {
              const out = bet.cashout ?? (flying && bet.auto && bet.auto <= multiplier ? bet.auto : null);
              return (
                <li key={bet.memberId} className="ledger-row">
                  <div className="ledger-button">
                    <span />
                    <Avatar member={memberById.get(bet.memberId)} size={32} />
                    <span className="ledger-who">
                      <span className="ledger-name">{name(bet.memberId)}</span>
                      <span className="ledger-note">
                        stawka {bet.amount}
                        {bet.auto ? `, auto ×${fmt(bet.auto)}` : ""}
                        {state?.phase === "betting" ? (bet.ready ? ", gotowy" : ", jeszcze nie gotowy") : ""}
                      </span>
                    </span>
                    <span className={out ? "ledger-amount amount-pos" : flying ? "ledger-amount casino-balance" : "ledger-amount"}>
                      {out ? `×${fmt(out)}` : flying ? "w rakiecie" : "przed startem"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {result && myResult && (
        <div className="race-result" role="dialog" aria-modal="true" aria-label="Wynik lotu">
          <div className="race-result-card">
            <p className="race-result-kicker">BUM! ×{fmt(result.crash)}</p>
            <p className={myResult.returned > myResult.amount ? "race-result-net race-result-win" : "race-result-net race-result-loss"}>
              {myResult.returned > myResult.amount ? `+${myResult.returned - myResult.amount} żetonów!` : `−${myResult.amount} żetonów`}
            </p>
            <p className="result-ball-label">
              {myResult.cashout ? `Wysiadka przy ×${fmt(myResult.cashout)} ze stawką ${myResult.amount}.` : `Rakieta wybuchła z tobą na pokładzie. Stawka ${myResult.amount} przepadła.`}
            </p>
            <div className="race-result-others">
              {result.results
                .filter(row => row.memberId !== me?.id)
                .map(row => (
                  <span key={row.memberId} className={row.returned > row.amount ? "line-win" : "line-loss"}>
                    {name(row.memberId)} {row.cashout ? `×${fmt(row.cashout)}` : "💥"} {row.returned - row.amount > 0 ? "+" : ""}
                    {row.returned - row.amount}
                  </span>
                ))}
            </div>
            <button type="button" className="spin-button" onClick={() => setResult(null)}>
              Lecimy dalej
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
