import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "../design/Icon";
import { useTableFeed } from "../live";
import { api, errorMessage, type RaceBet, type RaceState } from "../api";
import { music } from "../music";
import { setSound, sfx, soundOn, unlock } from "../sfx";
import { useStore } from "../store";
import { LobbyBanner, TablePresence } from "../TablePresence";
import { Avatar, inkFor } from "../ui";
import { FINISH, RaceTrack } from "./RaceTrack";

/**
 * Wyścig ekipy: 2 okrążenia stadionu, biegaczami są członkowie grupy.
 * Stawiasz na dowolną liczbę biegaczy, na zwycięzcę albo na podium. Gdy wszyscy obstawiający klikną
 * „Gotowy”, serwer rozgrywa bieg ze zdarzeniami, a wszyscy oglądają ten sam przebieg: odliczanie, płynny
 * bieg, komentarz, kamera na finiszu, zwolnione tempo przy remisie, fotofinisz i okno z wynikiem.
 * Po obróceniu telefonu stadion zajmuje cały ekran.
 */

const CHIPS = [10, 50, 100, 500];
const FRAME_MS = 300;
const COUNTDOWN = 3;
const BOOST_EVENTS = new Set(["turbo", "beer-good", "sprint"]);

type RaceRun = RaceState["races"][number];
type Kind = RaceBet["kind"];

const EVENT_TEXT: Record<string, { icon: string; text: (name: string) => string }> = {
  turbo: { icon: "🚀", text: name => `${name} odpala turbo!` },
  banana: { icon: "🍌", text: name => `${name} wywija orła na skórce od banana!` },
  "beer-good": { icon: "🍺", text: name => `${name} strzela piwko i dostaje skrzydeł!` },
  "beer-bad": { icon: "🥴", text: name => `${name} strzela piwko… i zaczyna się zataczać.` },
  stumble: { icon: "🦶", text: name => `${name} potyka się o własne nogi!` },
  sprint: { icon: "⚡", text: name => `${name} rusza z finiszem!` },
};

const betKey = (bet: Pick<RaceBet, "kind" | "runnerId">) => `${bet.kind}:${bet.runnerId}`;

export function Race({ scope, onBack }: { scope: string; onBack: () => void }) {
  const { me, memberById } = useStore();
  const [state, setState] = useState<RaceState | null>(null);
  const [draft, setDraft] = useState<Map<string, RaceBet>>(new Map());
  const [kind, setKind] = useState<Kind>("win");
  const [chip, setChip] = useState(CHIPS[1]!);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSoundState] = useState(soundOn);
  // odtwarzanie biegu
  const [playing, setPlaying] = useState<RaceRun | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [frame, setFrame] = useState(0);
  const [finished, setFinished] = useState<RaceRun | null>(null);
  const [result, setResult] = useState<RaceRun | null>(null);
  const [flash, setFlash] = useState(false);
  const [slow, setSlow] = useState(false);
  const [theater, setTheater] = useState(false);
  const [present, setPresent] = useState<string[] | undefined>(undefined);
  const seen = useRef<string | null | undefined>(undefined);
  const dirtyRef = useRef(false);
  const lively = useRef(false);
  const version = useRef(0);
  const raf = useRef(0);
  dirtyRef.current = dirty;

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      music.stop(0.2);
    },
    [],
  );

  const play = useCallback((race: RaceRun, replay = false) => {
    cancelAnimationFrame(raf.current);
    setPlaying(race);
    setFinished(null);
    setResult(null);
    setFrame(0);
    setSlow(false);
    setCountdown(COUNTDOWN);
    sfx.beep();
    let count = COUNTDOWN;
    const counter = window.setInterval(() => {
      count -= 1;
      setCountdown(count);
      if (count > 0) {
        sfx.beep();
        return;
      }
      window.clearInterval(counter);
      sfx.go();
      music.start();
      window.setTimeout(() => setCountdown(null), 650);

      // zwolnione tempo w ostatnich krokach, gdy na mecie jest na styk
      const last = race.ticks[race.ticks.length - 1]!;
      const sorted = [...last].sort((a, b) => b - a);
      const close = sorted.length > 1 && sorted[0]! - sorted[1]! < 4;
      const slowFrom = close ? race.ticks.length - 4 : Infinity;
      const end = race.ticks.length - 1;
      let position = 0;
      let previous = performance.now();
      let lastTick = 0;
      let bell = false;
      const step = (now: number) => {
        const rate = position >= slowFrom ? 0.32 : 1;
        setSlow(rate < 1);
        position = Math.min(end, position + ((now - previous) / FRAME_MS) * rate);
        previous = now;
        const tick = Math.floor(position);
        if (tick !== lastTick) {
          for (const event of race.events) if (event.tick > lastTick && event.tick <= tick) (BOOST_EVENTS.has(event.type) ? sfx.boost : sfx.slip)();
          const front = Math.max(...race.ticks[tick]!);
          if (!bell && front >= FINISH / 2) {
            bell = true;
            sfx.bell();
            music.finale();
          }
          lastTick = tick;
        }
        setFrame(position);
        if (position < end) {
          raf.current = requestAnimationFrame(step);
          return;
        }
        setSlow(false);
        setFlash(true);
        music.stop(0.6);
        sfx.finish();
        window.setTimeout(() => setFlash(false), 500);
        window.setTimeout(() => {
          setPlaying(null);
          setFinished(race);
          if (!replay) setResult(race);
        }, 1300);
      };
      raf.current = requestAnimationFrame(now => {
        previous = now;
        step(now);
      });
    }, 1000);
  }, []);

  const sync = useCallback(
    (next: RaceState) => {
      if (next.present) setPresent(next.present);
      setState(next);
      lively.current = next.bets.length > 0;
      const latest = next.races[0] ?? null;
      if (seen.current === undefined) {
        seen.current = latest?.id ?? null;
        if (latest && !next.bets.length) setFinished(latest);
      } else if (latest && latest.id !== seen.current) {
        seen.current = latest.id;
        play(latest);
      }
      if (!dirtyRef.current) {
        const mine = next.bets.find(row => row.memberId === me?.id)?.bets ?? [];
        setDraft(new Map(mine.map(bet => [betKey(bet), bet])));
      }
    },
    [me?.id, play],
  );

  useTableFeed({
    scope,
    game: "race",
    load: checkIn => api.race(scope, checkIn),
    onData: sync,
    onError: cause => setError(errorMessage(cause)),
    interval: () => (lively.current ? 1000 : 4000),
  });

  // zakłady lecą na serwer pół sekundy po ostatnim stuknięciu, żeby inni widzieli je od razu
  useEffect(() => {
    if (!dirty) return;
    const sent = version.current;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      setError(null);
      try {
        const next = await api.raceBets(scope, [...draft.values()]);
        if (version.current === sent) {
          setDirty(false);
          dirtyRef.current = false;
        }
        sync(next);
      } catch (cause) {
        setError(errorMessage(cause));
        setDirty(false);
        dirtyRef.current = false;
      }
      setBusy(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, scope, sync]);

  const name = (id: string | undefined | null) => (id === me?.id ? "Ty" : memberById.get(id ?? "")?.name ?? "…");
  const myChips = state?.players.find(row => row.memberId === me?.id);
  const myRow = state?.bets.find(row => row.memberId === me?.id);
  const draftTotal = [...draft.values()].reduce((sum, bet) => sum + bet.amount, 0);
  const available = (myChips?.balance ?? 0) + (myRow?.total ?? 0);
  const runners = playing?.runners ?? state?.runners ?? [];
  const podiumAllowed = (state?.runners.length ?? 0) >= 4;
  const bettors = state?.bets ?? [];
  const showFinal = Boolean(finished && !bettors.length && !playing);

  // płynne pozycje: interpolacja między krokami serwera
  const positions = (() => {
    if (playing) {
      const low = Math.floor(frame);
      const high = Math.min(low + 1, playing.ticks.length - 1);
      const fraction = frame - low;
      return playing.ticks[low]!.map((value, index) => value + (playing.ticks[high]![index]! - value) * fraction);
    }
    if (showFinal) return finished!.ticks[finished!.ticks.length - 1]!;
    return runners.map(() => 0);
  })();
  const order = playing || !showFinal ? runners.map((id, index) => ({ id, position: positions[index] ?? 0 })).sort((a, b) => b.position - a.position) : finished!.order.map(id => ({ id, position: 0 }));
  const front = Math.max(0, ...positions);
  const leader = playing && countdown === null ? order[0]?.id ?? null : null;
  const lap = playing ? Math.min(2, Math.floor(front / (FINISH / 2)) + 1) : null;
  const tick = Math.floor(frame);

  const recent = playing ? playing.events.filter(event => event.tick <= tick && event.tick > tick - 4) : [];
  const effects = new Map(recent.map(event => [event.runner, EVENT_TEXT[event.type]?.icon ?? ""]));
  const boosting = new Set(recent.filter(event => BOOST_EVENTS.has(event.type)).map(event => event.runner));
  const items = playing
    ? playing.events
        .filter(event => (event.type === "banana" || event.type === "beer-bad") && event.tick <= tick)
        .map(event => ({
          key: `${event.tick}-${event.runner}`,
          lane: event.runner,
          position: playing.ticks[event.tick]?.[event.runner] ?? 0,
          icon: event.type === "banana" ? "🍌" : "🍺",
        }))
    : [];
  const commentary = playing
    ? playing.events
        .filter(event => event.tick <= tick)
        .slice(-3)
        .reverse()
        .map(event => `${EVENT_TEXT[event.type]?.icon} ${EVENT_TEXT[event.type]?.text(name(playing.runners[event.runner]))}`)
    : [];
  if (playing && countdown === null && front >= FINISH / 2 && front < FINISH / 2 + 12) commentary.unshift("🔔 Ostatnie okrążenie!");
  if (playing && countdown === null && front >= FINISH - 22 && front < FINISH) commentary.unshift(`🏁 Finisz! Prowadzi ${name(order[0]?.id)}`);
  if (slow) commentary.unshift("🎥 Fotofinisz, zwolnione tempo!");
  const zoom = Boolean(playing && countdown === null && front >= FINISH - 24);

  // forma: miejsca z ostatnich 5 biegów
  const form = (id: string) =>
    (state?.races ?? [])
      .slice(0, 5)
      .map(race => race.order.indexOf(id) + 1)
      .filter(place => place > 0);

  const readyCount = bettors.filter(row => row.ready).length;
  const imReady = myRow?.ready ?? false;

  function change(update: (current: Map<string, RaceBet>) => Map<string, RaceBet>) {
    setDraft(update);
    version.current += 1;
    setDirty(true);
  }

  function addOn(runnerId: string) {
    unlock();
    if (playing) return;
    setError(null);
    if (kind === "podium" && !podiumAllowed) return;
    if (draftTotal + chip > available) {
      setError("Nie masz tylu żetonów.");
      return;
    }
    sfx.chip();
    change(current => {
      const next = new Map(current);
      const key = betKey({ kind, runnerId });
      next.set(key, { runnerId, kind, amount: (next.get(key)?.amount ?? 0) + chip });
      return next;
    });
  }

  function remove(key: string) {
    change(current => {
      const next = new Map(current);
      next.delete(key);
      return next;
    });
  }

  async function toggleReady() {
    unlock();
    setBusy(true);
    setError(null);
    try {
      sync(await api.raceReady(scope, !imReady));
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  // pełny ekran w apce: stadion obrócony bokiem na cały ekran (iPhone nie daje stronom prawdziwego pełnego ekranu)
  function fullscreen() {
    unlock();
    setTheater(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function closeTheater() {
    setTheater(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }

  const myResult = result?.results.find(row => row.memberId === me?.id);
  const lastRace = state?.races[0];

  return (
    <div className={playing ? "page page-game race race-live" : "page page-game race"} onPointerDown={unlock}>
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>

      <TablePresence scope={scope} game="race" present={present} ready={(state?.bets ?? []).filter(row => row.ready).map(row => row.memberId)} label="Na trybunach" />

      <LobbyBanner launchAt={state?.launchAt} now={state?.now} present={present} bettors={state?.bets ?? []} />
      <section className="board-panel race-panel race-stage">
        <div className="panel-head">
          <h2>Wyścig ekipy</h2>
          <span className="race-tools">
            <button
              type="button"
              className="icon-chip"
              aria-label={sound ? "Wycisz" : "Włącz dźwięk"}
              onClick={() => {
                if (sound) music.stop(0.2);
                else if (playing && countdown === null) window.setTimeout(() => music.start(), 100);
                setSound(!sound);
                setSoundState(!sound);
              }}
            >
              <Icon name="sound" className={sound ? "" : "off"} />
            </button>
            <button type="button" className="icon-chip" aria-label="Pełny ekran" onClick={fullscreen}>
              <Icon name="up" />
            </button>
            <span className="casino-chips">
              <span className="token-mini" aria-hidden="true" />
              {myChips?.balance ?? "…"}
            </span>
          </span>
        </div>

        <div className="race-hud">
          <span className="hud-pill">{lap ? `Okrążenie ${lap}/2` : "2 okrążenia"}</span>
          <span className="hud-pill">
            Zwycięzca ×{runners.length || "?"}
            {podiumAllowed ? `, podium ×${(runners.length / 3).toFixed(1).replace(".0", "")}` : ""}
          </span>
        </div>

        <div className="stadium-wrap">
          <RaceTrack
            runners={runners}
            positions={positions}
            memberById={memberById}
            leader={leader}
            winner={showFinal ? finished!.winner : null}
            effects={effects}
            boosting={boosting}
            items={items}
            zoom={zoom}
            meId={me?.id}
          />
          {countdown !== null && (
            <span key={countdown} className="race-countdown">
              {countdown > 0 ? countdown : "START!"}
            </span>
          )}
          {slow && <span className="slowmo-badge">ZWOLNIONE TEMPO</span>}
          {flash && <span className="photo-flash" aria-hidden="true" />}
        </div>

        {playing && (
          <div className="race-live-info">
            <ol className="race-standings" aria-label="Kolejność">
              {order.map((row, index) => (
                <li key={row.id} className={row.id === me?.id ? "standing-me" : ""}>
                  <span className="standing-place">{index + 1}</span>
                  <Avatar member={memberById.get(row.id)} size={18} />
                  {name(row.id)}
                </li>
              ))}
            </ol>
            {commentary.length > 0 && (
              <ul className="commentary" aria-live="polite">
                {commentary.slice(0, 3).map((line, index) => (
                  <li key={`${line}-${index}`} className={index === 0 ? "commentary-new" : ""}>
                    {line}
                  </li>
                ))}
              </ul>
            )}
            <p className="rotate-hint">Obróć telefon, żeby oglądać na całym ekranie.</p>
          </div>
        )}

        {!playing && (
          <>
            <p className="casino-status" aria-live="polite">
              {bettors.length
                ? `Obstawiających ${bettors.length}, gotowych ${readyCount}/${bettors.length}.`
                : showFinal
                  ? `Ostatni bieg wygrał(a) ${name(finished!.winner)}.`
                  : "Wybierz rodzaj zakładu i stukaj biegaczy niżej."}
            </p>
            {myRow && !dirty && (
              <button type="button" className={imReady ? "spin-button spin-button-ready" : "spin-button"} onClick={toggleReady} disabled={busy}>
                {imReady ? "Gotowy ✓  (stuknij, żeby cofnąć)" : "Gotowy"}
              </button>
            )}
            {lastRace && !bettors.length && (
              <button type="button" className="link replay-link" onClick={() => play(lastRace, true)}>
                Powtórka ostatniego biegu
              </button>
            )}
          </>
        )}
      </section>

      <section className="casino-betting">
        <div className="seg segmented-small" role="radiogroup" aria-label="Rodzaj zakładu">
          <button type="button" role="radio" aria-checked={kind === "win"} className={kind === "win" ? "on" : ""} onClick={() => setKind("win")}>
            Na zwycięzcę ×{runners.length}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={kind === "podium"}
            className={kind === "podium" ? "on" : ""}
            onClick={() => setKind("podium")}
            disabled={!podiumAllowed}
          >
            Na podium ×{(runners.length / 3).toFixed(1).replace(".0", "")}
          </button>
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

        <ul className="runner-cards">
          {(state?.runners ?? []).map(id => {
            const backers = bettors.flatMap(row => row.bets.filter(bet => bet.runnerId === id).map(bet => ({ ...bet, memberId: row.memberId, ready: row.ready })));
            const mine = [...draft.values()].filter(bet => bet.runnerId === id);
            const places = form(id);
            return (
              <li key={id}>
                <button type="button" className={mine.length ? "runner-card runner-card-on" : "runner-card"} onClick={() => addOn(id)} disabled={Boolean(playing)}>
                  <Avatar member={memberById.get(id)} size={38} />
                  <span className="runner-info">
                    <strong>{name(id)}</strong>
                    <span className="form-row" aria-label="Forma z ostatnich biegów">
                      {places.length ? (
                        places.map((place, index) => (
                          <span key={index} className={`form-place form-${place <= 3 ? place : "x"}`}>
                            {place}
                          </span>
                        ))
                      ) : (
                        <small>bez startów</small>
                      )}
                    </span>
                    <span className="lane-backers">
                      {backers
                        .filter(bet => bet.memberId !== me?.id)
                        .map(bet => (
                          <span key={`${bet.memberId}-${bet.kind}`} className="backer" style={{ "--c": inkFor(bet.memberId) } as CSSProperties}>
                            {name(bet.memberId)} {bet.amount}
                            {bet.kind === "podium" ? " podium" : ""}
                            {bet.ready && " ✓"}
                          </span>
                        ))}
                      {mine.map(bet => (
                        <span key={bet.kind} className="backer backer-mine" style={{ "--c": inkFor(me?.id ?? "") } as CSSProperties}>
                          ty {bet.amount}
                          {bet.kind === "podium" ? " podium" : ""}
                        </span>
                      ))}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {draft.size > 0 && (
          <ul className="bet-list">
            {[...draft.entries()].map(([key, bet]) => (
              <li key={key}>
                <span>
                  {bet.kind === "win" ? "Zwycięzca" : "Podium"}: {name(bet.runnerId)}
                </span>
                <strong>{bet.amount}</strong>
                <button type="button" className="bet-remove" aria-label="Usuń zakład" onClick={() => remove(key)} disabled={Boolean(playing)}>
                  <Icon name="x" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="hint hint-small">{dirty || busy ? "Kładę zakłady na stół…" : draftTotal ? `Na stole ${draftTotal} żetonów.` : "Stuknij biegacza, żeby dołożyć żeton wybranej wartości."}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {theater && (
        <div className="theater" role="dialog" aria-modal="true" aria-label="Wyścig na pełnym ekranie">
          <div className="theater-inner">
            <div className="theater-stage">
              <RaceTrack
                runners={runners}
                positions={positions}
                memberById={memberById}
                leader={leader}
                winner={showFinal ? finished!.winner : null}
                effects={effects}
                boosting={boosting}
                items={items}
                zoom={zoom}
                meId={me?.id}
              />
              {countdown !== null && (
                <span key={countdown} className="race-countdown">
                  {countdown > 0 ? countdown : "START!"}
                </span>
              )}
              {slow && <span className="slowmo-badge">ZWOLNIONE TEMPO</span>}
              {flash && <span className="photo-flash" aria-hidden="true" />}
            </div>
            <aside className="theater-side">
              <div className="theater-top">
                <span className="hud-pill">{lap ? `Okrążenie ${lap}/2` : playing ? "Start" : "Czekamy na bieg"}</span>
                <button type="button" className="icon-chip" aria-label="Zamknij pełny ekran" onClick={closeTheater}>
                  <Icon name="x" />
                </button>
              </div>
              <ol className="race-standings theater-standings" aria-label="Kolejność">
                {order.map((row, index) => (
                  <li key={row.id} className={row.id === me?.id ? "standing-me" : ""}>
                    <span className="standing-place">{index + 1}</span>
                    <Avatar member={memberById.get(row.id)} size={18} />
                    {name(row.id)}
                  </li>
                ))}
              </ol>
              {commentary.length > 0 && (
                <ul className="commentary">
                  {commentary.slice(0, 3).map((line, index) => (
                    <li key={`${line}-${index}`} className={index === 0 ? "commentary-new" : ""}>
                      {line}
                    </li>
                  ))}
                </ul>
              )}
              {!playing && myRow && !dirty && (
                <button type="button" className={imReady ? "spin-button spin-button-ready" : "spin-button"} onClick={toggleReady} disabled={busy}>
                  {imReady ? "Gotowy ✓" : "Gotowy"}
                </button>
              )}
            </aside>
          </div>
        </div>
      )}

      {result && (
        <div className="race-result" role="dialog" aria-modal="true" aria-label="Wynik wyścigu">
          <div className="race-result-card">
            <p className="race-result-kicker">Meta!</p>
            <div className="podium">
              {[1, 0, 2].map(place => {
                const id = result.order[place];
                if (!id) return <span key={place} />;
                return (
                  <div key={id} className={`podium-step podium-${place + 1}`}>
                    <Avatar member={memberById.get(id)} size={place === 0 ? 54 : 40} crown={place === 0} />
                    <span className="podium-name">{name(id)}</span>
                    <span className="podium-block">{place + 1}</span>
                  </div>
                );
              })}
            </div>
            {myResult ? (
              <>
                <p className={myResult.returned > myResult.staked ? "race-result-net race-result-win" : "race-result-net race-result-loss"}>
                  {myResult.returned > myResult.staked
                    ? `+${myResult.returned - myResult.staked} żetonów!`
                    : myResult.returned === myResult.staked
                      ? "Wychodzisz na zero"
                      : `−${myResult.staked - myResult.returned} żetonów`}
                </p>
                <ul className="race-result-lines">
                  {(myResult.bets ?? []).map(bet => (
                    <li key={`${bet.kind}-${bet.runnerId}`} className={bet.returned > 0 ? "line-win" : "line-loss"}>
                      <span>
                        {bet.kind === "win" ? "Zwycięzca" : "Podium"}: {name(bet.runnerId)}
                      </span>
                      <strong>{bet.returned > 0 ? `+${bet.returned - bet.amount}` : `−${bet.amount}`}</strong>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="race-result-net">Nie grasz w tym biegu.</p>
            )}
            <div className="race-result-others">
              {result.results
                .filter(row => row.memberId !== me?.id)
                .map(row => (
                  <span key={row.memberId} className={row.returned > row.staked ? "line-win" : "line-loss"}>
                    {name(row.memberId)} {row.returned - row.staked > 0 ? "+" : ""}
                    {row.returned - row.staked}
                  </span>
                ))}
            </div>
            <button type="button" className="spin-button" onClick={() => setResult(null)}>
              Gramy dalej
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
