import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Icon } from "../design/Icon";
import { useTableFeed } from "../live";
import { api, errorMessage, type CasinoBet, type CasinoTable } from "../api";
import { unlock } from "../sfx";
import { useStore } from "../store";
import { LobbyBanner, TablePresence } from "../TablePresence";
import { Avatar, inkFor } from "../ui";
import { RouletteTable, type PlacedBet } from "./RouletteTable";
import { colorOf, restingRotation, RouletteWheel, ORDER, SEGMENT, SPIN_MS } from "./RouletteWheel";
import { betKey as keyOf, covers, describeBet as describe, oddsOf, type BetMode, type TableBet } from "./rouletteBets";

/**
 * Europejska ruletka na żetony. Każdy obstawia i klika „Gotowy”; gdy gotowi są wszyscy z zakładami,
 * serwer sam kręci. Są wszystkie zakłady: pojedyncze, split, ulica, trio, narożnik, pierwsza czwórka,
 * six line oraz zewnętrzne.
 */

const CHIPS = [10, 50, 100, 500];

const MODES: { id: BetMode; label: string; odds: string; hint: string; glyph: string }[] = [
  { id: "single", label: "Liczba", odds: "35:1", hint: "Stuknij pole, żeby postawić.", glyph: "-x----" },
  { id: "split", label: "Split", odds: "17:1", hint: "Stuknij linię między dwiema liczbami.", glyph: "xx----" },
  { id: "street", label: "Ulica", odds: "11:1", hint: "Stuknij rząd trzech liczb.", glyph: "xxx---" },
  { id: "corner", label: "Narożnik", odds: "8:1", hint: "Stuknij skrzyżowanie linii.", glyph: "xx-xx-" },
  { id: "six", label: "Six line", odds: "5:1", hint: "Stuknij linię między dwoma rzędami.", glyph: "xxxxxx" },
  { id: "zero", label: "Z zerem", odds: "8–17:1", hint: "Stuknij punkt na krawędzi zera.", glyph: "x-----" },
];

function ModeGlyph({ glyph, zero }: { glyph: string; zero: boolean }) {
  return (
    <span className="mode-glyph" aria-hidden="true">
      <span className={zero ? "mode-glyph-top mode-glyph-on" : "mode-glyph-top"} />
      {[...glyph].map((cell, index) => (
        <span key={index} className={cell === "x" ? "mode-glyph-on" : undefined} />
      ))}
    </span>
  );
}

/** Wypłata zakładu (razem ze stawką), tak jak liczy serwer. */
function payoutOf(bet: CasinoBet, n: number): number {
  if (!covers(bet, n)) return 0;
  if (bet.type === "numbers") return bet.amount * (36 / (bet.numbers?.length ?? 36));
  return bet.amount * (bet.type === "straight" ? 36 : bet.type === "dozen" || bet.type === "column" ? 3 : 2);
}

export function Casino({ scope, onBack }: { scope: string; onBack: () => void }) {
  const { me, memberById } = useStore();
  const [table, setTable] = useState<CasinoTable | null>(null);
  const [draft, setDraft] = useState<Map<string, CasinoBet>>(new Map());
  const [dirty, setDirty] = useState(false);
  const [chip, setChip] = useState(CHIPS[1]!);
  const [mode, setMode] = useState<BetMode>("single");
  const [selected, setSelected] = useState<TableBet | null>(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [shown, setShown] = useState<CasinoTable["spins"][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<string | null | undefined>(undefined);
  const lastBets = useRef<CasinoBet[]>([]);
  const [present, setPresent] = useState<string[] | undefined>(undefined);
  const [outcome, setOutcome] = useState<{ spin: CasinoTable["spins"][number]; bets: CasinoBet[] } | null>(null);
  const knownChips = useRef<Set<string> | null>(null);
  const [freshChips, setFreshChips] = useState<Set<string>>(new Set());
  const saveTimer = useRef(0);
  const version = useRef(0);
  const busyTable = useRef(false);
  const wheelPanel = useRef<HTMLElement>(null);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;

  const animateTo = useCallback((spin: CasinoTable["spins"][number]) => {
    const center = ORDER.indexOf(spin.number) * SEGMENT + SEGMENT / 2;
    setRotation(previous => previous + 360 * 6 + ((((-center - previous) % 360) + 360) % 360));
    setSpinning(true);
    setShown(spin);
    setSelected(null);
    const panel = wheelPanel.current?.getBoundingClientRect();
    if (panel && (panel.bottom < 120 || panel.top > window.innerHeight * 0.5)) {
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      wheelPanel.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    }
    const mine = lastBets.current;
    window.setTimeout(() => {
      setSpinning(false);
      setOutcome({ spin, bets: mine });
    }, SPIN_MS + 350);
  }, []);

  const sync = useCallback(
    (next: CasinoTable) => {
      if (next.present) setPresent(next.present);
      setTable(next);
      busyTable.current = next.bets.length > 0;
      // moje zakłady sprzed zakręcenia, do rozpiski w oknie wyniku (serwer czyści je po rozliczeniu)
      const myBets = next.bets.find(row => row.memberId === me?.id)?.bets;
      if (myBets?.length) lastBets.current = myBets;
      // żetony, których przed chwilą nie było: błysną na stole
      const keys = new Set(next.bets.filter(row => row.memberId !== me?.id).flatMap(row => row.bets.map(bet => `${row.memberId}|${keyOf(bet)}|${bet.amount}`)));
      if (knownChips.current) {
        const fresh = [...keys].filter(key => !knownChips.current!.has(key));
        if (fresh.length) {
          setFreshChips(new Set(fresh));
          window.setTimeout(() => setFreshChips(new Set()), 1300);
        }
      }
      knownChips.current = keys;
      const latest = next.spins[0] ?? null;
      if (seen.current === undefined) {
        seen.current = latest?.id ?? null;
        if (latest) {
          setRotation(restingRotation(latest.number));
          setShown(latest);
        }
      } else if (latest && latest.id !== seen.current) {
        seen.current = latest.id;
        animateTo(latest);
      }
      if (!dirtyRef.current) {
        const mine = next.bets.find(row => row.memberId === me?.id)?.bets ?? [];
        setDraft(new Map(mine.map(bet => [keyOf(bet), bet])));
      }
    },
    [animateTo, me?.id],
  );

  // co sekundę, gdy coś się dzieje (zakłady na stole albo kręci się koło), co 4 s przy pustym stole
  // stan stołu: od razu po każdej zmianie (połączenie na żywo), zapasowo co 1–4 s
  useTableFeed({
    scope,
    game: "casino",
    load: checkIn => api.casino(scope, checkIn),
    onData: sync,
    onError: cause => setError(errorMessage(cause)),
    interval: () => (busyTable.current ? 1000 : 4000),
  });

  const myChips = table?.players.find(row => row.memberId === me?.id);
  const onTable = table?.bets.find(row => row.memberId === me?.id)?.total ?? 0;
  const draftTotal = [...draft.values()].reduce((sum, bet) => sum + bet.amount, 0);
  const available = (myChips?.balance ?? 0) + onTable;

  function add(bet: TableBet) {
    if (spinning) return;
    setError(null);
    if (draftTotal + chip > available) {
      setError("Nie masz tylu żetonów.");
      return;
    }
    setDraft(current => {
      const next = new Map(current);
      const existing = next.get(keyOf(bet));
      next.set(keyOf(bet), { ...bet, amount: (existing?.amount ?? 0) + chip });
      return next;
    });
    version.current += 1;
    setDirty(true);
  }

  // każdy żeton od razu idzie na stół (pół sekundy po ostatnim stuknięciu), żeby inni widzieli go na żywo
  useEffect(() => {
    if (!dirty) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void submit([...draft.values()]), 300);
    return () => window.clearTimeout(saveTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, dirty]);

  function remove(key: string) {
    setDraft(current => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    version.current += 1;
    setDirty(true);
  }

  function pick(bet: TableBet) {
    if (spinning) return;
    if (selected && keyOf(selected) === keyOf(bet)) add(bet);
    else {
      setError(null);
      setSelected(bet);
    }
  }

  async function submit(bets: CasinoBet[]) {
    const sent = version.current;
    setBusy(true);
    setError(null);
    try {
      const next = await api.placeBets(scope, bets);
      // jeśli w trakcie zapisu dołożono kolejne żetony, zostają w szkicu i pójdą następnym zapisem
      if (version.current === sent) {
        setDirty(false);
        dirtyRef.current = false;
      }
      sync(next);
    } catch (cause) {
      setError(errorMessage(cause));
      // nie udało się (np. za mało żetonów): wracamy do tego, co naprawdę leży na stole
      setDirty(false);
      dirtyRef.current = false;
    }
    setBusy(false);
  }

  async function toggleReady(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      sync(await api.ready(scope, next));
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }



  // na stole: zakłady innych z serwera i moje (szkic, dopóki nie postawię)
  const placed = useMemo<PlacedBet[]>(() => {
    const others = (table?.bets ?? [])
      .filter(row => row.memberId !== me?.id)
      .flatMap(row => row.bets.map(bet => ({ memberId: row.memberId, bet, amount: bet.amount, fresh: freshChips.has(`${row.memberId}|${keyOf(bet)}|${bet.amount}`) })));
    const mine = [...draft.values()].map(bet => ({ memberId: me?.id ?? "", bet, amount: bet.amount, draft: dirty }));
    return [...others, ...mine];
  }, [table, draft, dirty, me?.id, freshChips]);

  const players = [...(table?.players ?? [])].sort((a, b) => b.balance - a.balance);
  const myResult = !spinning ? shown?.results.find(row => row.memberId === me?.id) : undefined;
  const myNet = myResult ? myResult.returned - myResult.staked : null;
  const bettors = table?.bets ?? [];
  const totalOnTable = bettors.reduce((sum, row) => sum + row.total, 0);
  const readyCount = bettors.filter(row => row.ready).length;
  const imReady = bettors.find(row => row.memberId === me?.id)?.ready ?? false;
  const waitingFor = bettors.filter(row => !row.ready).map(row => (row.memberId === me?.id ? "ciebie" : memberById.get(row.memberId)?.name));
  const modeInfo = MODES.find(item => item.id === mode)!;

  return (
    <div className="page page-game casino" onPointerDown={unlock}>
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>

      <TablePresence scope={scope} game="casino" present={present} ready={(table?.bets ?? []).filter(row => row.ready).map(row => row.memberId)} />

      <LobbyBanner launchAt={table?.launchAt} now={table?.now} present={present} bettors={table?.bets ?? []} />
      <section className="board-panel casino-panel" ref={wheelPanel}>
        <div className="panel-head">
          <h2>Kasyno</h2>
          <span className="casino-chips">
            <span className="token-mini" aria-hidden="true" />
            {myChips?.balance ?? "…"}
          </span>
        </div>

        <RouletteWheel rotation={rotation} spinning={spinning} spinKey={shown?.id ?? null} result={shown?.number ?? null} />

        <p className={`casino-status ${myNet !== null && myNet > 0 ? "casino-status-win" : ""}`} aria-live="polite">
          {spinning
            ? "Kulka w grze…"
            : myNet !== null
              ? myNet > 0
                ? `Wygrywasz ${myNet} żetonów!`
                : myNet < 0
                  ? `Przegrywasz ${-myNet} żetonów.`
                  : "Wychodzisz na zero."
              : totalOnTable > 0
                ? `Na stole ${totalOnTable}. Gotowi ${readyCount}/${bettors.length}${waitingFor.length ? `, czekamy na: ${waitingFor.join(", ")}` : ""}.`
                : "Obstawiajcie. Koło rusza, gdy wszyscy są gotowi."}
        </p>
        {myNet !== null && myNet > 0 && (
          <div className="casino-win" aria-hidden="true">
            {Array.from({ length: 16 }, (_, index) => (
              <span key={index} className="win-coin" style={{ "--i": index } as CSSProperties} />
            ))}
          </div>
        )}

        {table && table.spins.length > 0 && (
          <ol className="history-balls" aria-label="Ostatnie wyniki">
            {table.spins.map(item => (
              <li key={item.id} className={`ball-chip ball-chip-${colorOf(item.number)}`}>
                {item.number}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="casino-betting">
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

        <div className="bet-modes" role="radiogroup" aria-label="Rodzaj zakładu">
          {MODES.map(item => (
            <button
              type="button"
              key={item.id}
              role="radio"
              aria-checked={mode === item.id}
              className={mode === item.id ? "bet-mode bet-mode-on" : "bet-mode"}
              onClick={() => {
                setMode(item.id);
                setSelected(null);
              }}
            >
              <ModeGlyph glyph={item.glyph} zero={item.id === "zero"} />
              <span className="bet-mode-label">{item.label}</span>
              <small>{item.odds}</small>
            </button>
          ))}
        </div>

        <RouletteTable placed={placed} memberById={memberById} mode={mode} selected={selected} chip={chip} onPick={pick} />

        {selected ? (
          <div className="bet-preview" aria-live="polite">
            <span className="bet-preview-what">
              <strong>{describe(selected)}</strong>
              <span>
                wypłata {oddsOf(selected)}
                {draft.get(keyOf(selected)) ? `, na polu ${draft.get(keyOf(selected))!.amount}` : ""}
              </span>
            </span>
            <button type="button" className="btn primary small bet-preview-place" onClick={() => add(selected)} disabled={spinning}>
              Postaw {chip}
            </button>
            <button type="button" className="bet-preview-close" aria-label="Zamknij podgląd zakładu" onClick={() => setSelected(null)}>
              <Icon name="x" />
            </button>
          </div>
        ) : (
          <p className="bet-hint">{modeInfo.hint}</p>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {draft.size > 0 && (
          <div className="my-bets">
            <div className="my-bets-head">
              <h3>Twoje zakłady</h3>
              <strong>{draftTotal}</strong>
              <button
                type="button"
                className="my-bets-clear"
                disabled={busy || spinning}
                onClick={() => {
                  setDraft(new Map());
                  setSelected(null);
                  void submit([]);
                }}
              >
                Zdejmij wszystko
              </button>
            </div>
            <ul className="bet-list">
              {[...draft.entries()].map(([key, bet]) => (
                <li key={key}>
                  <span>{describe(bet)}</span>
                  <small>{oddsOf(bet)}</small>
                  <strong>{bet.amount}</strong>
                  <button type="button" className="bet-remove" aria-label={`Usuń zakład ${describe(bet)}`} onClick={() => remove(key)} disabled={spinning}>
                    <Icon name="x" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(onTable > 0 || draft.size > 0) && (
          <button
            type="button"
            className={imReady && !dirty ? "spin-button spin-button-ready" : "spin-button"}
            onClick={() => void toggleReady(!imReady)}
            disabled={dirty || busy || spinning}
            aria-pressed={imReady}
          >
            {dirty ? (
              "Kładę na stół…"
            ) : imReady ? (
              <>
                <Icon name="check" />
                Gotowy
                <small>stuknij, żeby cofnąć</small>
              </>
            ) : (
              "Gotowy"
            )}
          </button>
        )}

        {bettors.length > 0 && (
          <ul className="table-legend">
            {bettors.map(row => (
              <li key={row.memberId} style={{ "--c": inkFor(row.memberId) } as CSSProperties}>
                <span className="legend-dot" aria-hidden="true" />
                {row.memberId === me?.id ? "Ty" : memberById.get(row.memberId)?.name}
                <strong>{row.total}</strong>
                {row.ready && <span className="legend-ready">gotowy</span>}
              </li>
            ))}
          </ul>
        )}

        {myChips && myChips.balance < 10 && onTable === 0 && <p className="hint hint-small">Brak żetonów? Przydziela je admin grupy.</p>}
      </section>

      <section className="board-panel">
        <div className="panel-head">
          <h2>Tablica kasyna</h2>
        </div>
        <ol className="ledger">
          {players.map((row, index) => {
            const member = memberById.get(row.memberId);
            const bet = table?.bets.find(item => item.memberId === row.memberId);
            const king = index === 0 && row.balance > 0;
            return (
              <li key={row.memberId} className="ledger-row">
                <div className="ledger-button">
                  <span className="ledger-rank">{index + 1}</span>
                  <Avatar member={member} size={34} crown={king} />
                  <span className="ledger-who">
                    <span className="ledger-name">
                      {member?.name}
                      {row.memberId === me?.id && <span className="ledger-you"> (ty)</span>}
                    </span>
                    <span className="ledger-note">
                      {king ? "król kasyna" : row.balance <= 0 && !bet ? "bankrut" : `${row.spins} gier, rekord +${row.biggestWin}`}
                      {bet && `, na stole ${bet.total}${bet.ready ? ", gotowy" : ""}`}
                    </span>
                  </span>
                  <span className={row.balance <= 0 ? "ledger-amount amount-neg" : "ledger-amount casino-balance"}>{row.balance}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="casino-foot">Gra na żetony, bez prawdziwych pieniędzy. Żetony przydziela admin.</p>
      </section>
      {outcome && (
        <div className="race-result" role="dialog" aria-modal="true" aria-label="Wynik ruletki">
          <div className="race-result-card">
            <p className="race-result-kicker">Wypadło</p>
            <span className={`result-ball result-ball-${colorOf(outcome.spin.number)}`}>{outcome.spin.number}</span>
            <p className="result-ball-label">
              {outcome.spin.number === 0 ? "zero" : `${colorOf(outcome.spin.number) === "red" ? "czerwone" : "czarne"}, ${outcome.spin.number % 2 === 0 ? "parzyste" : "nieparzyste"}, ${outcome.spin.number <= 18 ? "1–18" : "19–36"}`}
            </p>
            {(() => {
              const mine = outcome.spin.results.find(row => row.memberId === me?.id);
              if (!mine) return <p className="race-result-net">Nie grasz w tej rundzie.</p>;
              const net = mine.returned - mine.staked;
              return (
                <>
                  <p className={net > 0 ? "race-result-net race-result-win" : "race-result-net race-result-loss"}>
                    {net > 0 ? `+${net} żetonów!` : net === 0 ? "Wychodzisz na zero" : `−${-net} żetonów`}
                  </p>
                  <ul className="race-result-lines">
                    {[...outcome.bets]
                      .sort((a, b) => payoutOf(b, outcome.spin.number) - b.amount - (payoutOf(a, outcome.spin.number) - a.amount))
                      .map(bet => {
                      const back = payoutOf(bet, outcome.spin.number);
                      return (
                        <li key={keyOf(bet)} className={back > 0 ? "line-win" : "line-loss"}>
                          <span>{describe(bet)}</span>
                          <strong>{back > 0 ? `+${back - bet.amount}` : `−${bet.amount}`}</strong>
                        </li>
                      );
                    })}
                  </ul>
                </>
              );
            })()}
            <div className="race-result-others">
              {outcome.spin.results
                .filter(row => row.memberId !== me?.id)
                .map(row => (
                  <span key={row.memberId} className={row.returned > row.staked ? "line-win" : "line-loss"}>
                    {memberById.get(row.memberId)?.name} {row.returned - row.staked > 0 ? "+" : ""}
                    {row.returned - row.staked}
                  </span>
                ))}
            </div>
            <button
              type="button"
              className="spin-button"
              onClick={() => {
                setOutcome(null);
                lastBets.current = [];
              }}
            >
              Gramy dalej
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
