import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import { useTableFeed } from "../live";
import { api, errorMessage, type WheelSpin, type WheelState } from "../api";
import { DEFAULT_CATEGORY } from "../model";
import { parseMoney, formatMoney } from "../money";
import { sfx, unlock } from "../sfx";
import { useStore } from "../store";
import { TablePresence } from "../TablePresence";
import { CompactReceipt } from "../trust";
import { Avatar, initials, inkFor, MemberPicker } from "../ui";
import { Icon } from "../design/Icon";

/**
 * Losowanie „kto robi”: koło z osobami z grupy. Losuje serwer, a wszyscy przy kole oglądają to samo kręcenie.
 * Historia pokazuje, kto ile razy co wylosował. Opcjonalnie przegrany płaci rachunek (powstaje wydatek).
 */

const TASKS = ["Kto stawia?", "Kto prowadzi?", "Kto zmywa?", "Kto idzie po piwo?", "Kto wynosi śmieci?", "Kto rezerwuje?", "Kto gotuje?"];
const SPIN_MS = 5600;

/** Ten sam „losowy” punkt w polu u wszystkich: liczony z id losowania. */
function jitter(id: string): number {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return ((hash % 1000) / 1000) * 0.7 + 0.15;
}

function FortuneWheel({ participants, rotation, spinning, winner }: { participants: string[]; rotation: number; spinning: boolean; winner: string | null }) {
  const { memberById } = useStore();
  const n = Math.max(participants.length, 1);
  const segment = 360 / n;
  const slices = useMemo(
    () =>
      participants.map((id, index) => {
        const start = ((index * segment - 90) * Math.PI) / 180;
        const end = (((index + 1) * segment - 90) * Math.PI) / 180;
        const mid = (((index + 0.5) * segment - 90) * Math.PI) / 180;
        const large = segment > 180 ? 1 : 0;
        const path = `M0 0 L${Math.cos(start) * 100} ${Math.sin(start) * 100} A100 100 0 ${large} 1 ${Math.cos(end) * 100} ${Math.sin(end) * 100} Z`;
        return { id, path, x: Math.cos(mid) * 64, y: Math.sin(mid) * 64 };
      }),
    [participants, segment],
  );

  return (
    <div className={spinning ? "fortune fortune-spinning" : "fortune"}>
      <span className="fortune-pointer" aria-hidden="true" />
      <svg viewBox="-112 -112 224 224" aria-hidden="true">
        <circle r="106" className="fortune-rim" />
        <g style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.15, 0.7, 0.1, 1)` : "none" }}>
          {slices.map((slice, index) => (
            <g key={slice.id}>
              <path d={slice.path} className={`fortune-slice s${index % 4}`} />
              <text x={slice.x} y={slice.y} className={`fortune-initials t${index % 4}`}>
                {initials(memberById.get(slice.id)?.name ?? "?")}
              </text>
            </g>
          ))}
          <circle r="15" className="fortune-hub" />
        </g>
      </svg>
      {winner && !spinning && (
        <span className="fortune-winner">
          <Avatar member={memberById.get(winner)} size={56} />
        </span>
      )}
    </div>
  );
}

export function Wheel({ scope, onBack }: { scope: string; onBack: () => void }) {
  const { me, snapshot, memberById } = useStore();
  const members = snapshot.members;
  const [state, setState] = useState<WheelState | null>(null);
  const [present, setPresent] = useState<string[] | undefined>(undefined);
  const [question, setQuestion] = useState(TASKS[0]!);
  const [custom, setCustom] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(members.map(member => member.id)));
  const [skipLast, setSkipLast] = useState(false);
  const [bill, setBill] = useState(false);
  const [amount, setAmount] = useState("");
  const [receiptKey, setReceiptKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<WheelSpin | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [reveal, setReveal] = useState<WheelSpin | null>(null);
  const seen = useRef<string | null | undefined>(undefined);
  const spinningRef = useRef(false);

  const play = useCallback((spin: WheelSpin) => {
    const n = spin.participants.length;
    const segment = 360 / n;
    const index = spin.participants.indexOf(spin.winner);
    const target = -(index * segment + segment * jitter(spin.id));
    setShown(spin);
    setReveal(null);
    setSpinning(true);
    spinningRef.current = true;
    setRotation(previous => previous + 360 * 7 + ((((target - previous) % 360) + 360) % 360));
    // klekotka: tyka coraz wolniej, jak zwalnia koło
    let elapsed = 0;
    let delay = 40;
    const tickLoop = () => {
      if (elapsed > SPIN_MS - 200) return;
      sfx.tick();
      delay = Math.min(420, delay * 1.075);
      elapsed += delay;
      window.setTimeout(tickLoop, delay);
    };
    tickLoop();
    window.setTimeout(() => {
      setSpinning(false);
      spinningRef.current = false;
      sfx.win();
      setReveal(spin);
    }, SPIN_MS + 100);
  }, []);

  const sync = useCallback(
    (next: WheelState) => {
      setState(next);
      if (next.present) setPresent(next.present);
      const latest = next.spins[0] ?? null;
      if (seen.current === undefined) {
        seen.current = latest?.id ?? null;
        if (latest) {
          const segment = 360 / latest.participants.length;
          setRotation(-(latest.participants.indexOf(latest.winner) * segment + segment * jitter(latest.id)));
          setShown(latest);
        }
      } else if (latest && latest.id !== seen.current) {
        seen.current = latest.id;
        play(latest);
      }
    },
    [play],
  );

  useTableFeed({
    scope,
    game: "wheel",
    load: checkIn => api.wheel(scope, checkIn),
    onData: sync,
    onError: cause => setError(errorMessage(cause)),
    interval: () => 1500,
  });

  const finalQuestion = question === "custom" ? custom.trim() : question;
  const lastForQuestion = state?.spins.find(spin => spin.question === finalQuestion)?.winner;
  const participants = members.map(member => member.id).filter(id => chosen.has(id) && !(skipLast && id === lastForQuestion));
  const billCents = parseMoney(amount) ?? 0;
  const ready = finalQuestion.length > 0 && participants.length >= 2 && !spinning && (!bill || (billCents > 0 && receiptKey));

  async function spin() {
    unlock();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const next = await api.wheelSpin(
        scope,
        finalQuestion,
        participants,
        bill && receiptKey ? { title: `${finalQuestion.replace("?", "")}: rachunek`, amountCents: billCents, receiptKey, category: DEFAULT_CATEGORY } : null,
      );
      sync(next);
      setBill(false);
      setAmount("");
      setReceiptKey(null);
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  const name = (id: string) => (id === me?.id ? "Ty" : memberById.get(id)?.name ?? "…");
  // kto ile razy wylosował dane zadanie (z ostatnich losowań)
  const tally = new Map<string, number>();
  for (const item of state?.spins ?? []) if (item.question === finalQuestion) tally.set(item.winner, (tally.get(item.winner) ?? 0) + 1);

  return (
    <div className="page page-game wheel-screen" onPointerDown={unlock}>
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>

      <TablePresence scope={scope} game="wheel" present={present} label="Przy kole" />

      <section className="board-panel fortune-panel">
        <div className="panel-head">
          <h2>Losowanie</h2>
          {shown && <span className="hud-pill">{shown.question}</span>}
        </div>
        <FortuneWheel participants={shown && (spinning || reveal) ? shown.participants : participants} rotation={rotation} spinning={spinning} winner={reveal?.winner ?? null} />
        <p className="casino-status" aria-live="polite">
          {spinning
            ? `${shown?.question} Kręci się…`
            : reveal
              ? `${reveal.question.replace("?", "")}: ${name(reveal.winner)}!${reveal.amountCents ? ` Płaci ${formatMoney(reveal.amountCents)}.` : ""}`
              : "Wybierz zadanie i osoby, potem zakręć."}
        </p>
        <button type="button" className="spin-button" onClick={spin} disabled={!ready || busy}>
          {spinning ? "Kręci się…" : "Zakręć kołem"}
        </button>
      </section>

      <section className="casino-betting">
        <div className="field">
          <span>Co losujemy</span>
          <div className="chips chips-wrap">
            {TASKS.map(task => (
              <button type="button" key={task} className={question === task ? "chip on" : "chip"} onClick={() => setQuestion(task)}>
                {task}
              </button>
            ))}
            <button type="button" className={question === "custom" ? "chip on" : "chip"} onClick={() => setQuestion("custom")}>
              Własne…
            </button>
          </div>
          {question === "custom" && <input className="wheel-custom" value={custom} onChange={event => setCustom(event.target.value)} maxLength={60} placeholder="np. Kto kupuje bilety?" autoFocus />}
        </div>

        <div className="field">
          <span>
            Kto bierze udział <em className="field-aside">{participants.length} os.</em>
          </span>
          <MemberPicker
            members={members}
            selected={chosen}
            multiple
            size={36}
            onToggle={id =>
              setChosen(current => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              })
            }
          />
        </div>

        {lastForQuestion && (
          <label className="toggle-row">
            <input type="checkbox" checked={skipLast} onChange={event => setSkipLast(event.target.checked)} />
            <span>Pomiń osobę, która wylosowała to ostatnio ({name(lastForQuestion)})</span>
          </label>
        )}

        <label className="toggle-row">
          <input type="checkbox" checked={bill} onChange={event => setBill(event.target.checked)} />
          <span>Wylosowana osoba płaci rachunek: twój zapłacony rachunek przechodzi na nią</span>
        </label>
        {bill && (
          <div className="expense-row">
            <label className="field date-compact">
              <span className="visually-hidden">Kwota rachunku</span>
              <input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder="Kwota, np. 240" />
            </label>
            <CompactReceipt value={receiptKey} onChange={setReceiptKey} required />
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {tally.size > 0 && (
        <section className="board-panel">
          <div className="panel-head">
            <h2>{finalQuestion} Kto ile razy</h2>
          </div>
          <ul className="tally">
            {[...tally.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([id, count]) => (
                <li key={id} style={{ "--c": inkFor(id), "--w": `${(count / Math.max(...tally.values())) * 100}%` } as CSSProperties}>
                  <Avatar member={memberById.get(id)} size={24} />
                  <span className="tally-name">{name(id)}</span>
                  <span className="tally-bar" aria-hidden="true" />
                  <strong>{count}</strong>
                </li>
              ))}
          </ul>
        </section>
      )}

      {(state?.spins.length ?? 0) > 0 && (
        <section className="sec">
          <div className="sec-head">
            <h2>Ostatnie losowania</h2>
          </div>
          <ul className="activity">
            {state!.spins.map(item => (
              <li key={item.id}>
                <div className="activity-row">
                  <Avatar member={memberById.get(item.winner)} size={34} />
                  <span className="activity-main">
                    <span className="activity-title">
                      {item.question} {name(item.winner)}
                    </span>
                    <span className="activity-meta">
                      zakręcone przez: {name(item.actorId)}, {new Date(item.at).toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, spośród {item.participants.length} os.
                    </span>
                  </span>
                  {item.amountCents ? <span className="activity-amount">{formatMoney(item.amountCents)}</span> : <span />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {reveal && (
        <div className="race-result" role="dialog" aria-modal="true" aria-label="Wynik losowania" onClick={() => setReveal(null)}>
          <div className="race-result-card fortune-reveal">
            <p className="race-result-kicker">{reveal.question}</p>
            <span className="fortune-reveal-face">
              <Avatar member={memberById.get(reveal.winner)} size={96} crown />
            </span>
            <p className="race-result-net race-result-win">{name(reveal.winner)}!</p>
            {reveal.amountCents ? <p className="result-ball-label">Rachunek {formatMoney(reveal.amountCents)} jest już wpisany na tę osobę.</p> : null}
            <div className="casino-win" aria-hidden="true">
              {Array.from({ length: 16 }, (_, index) => (
                <span key={index} className="win-coin" style={{ "--i": index } as CSSProperties} />
              ))}
            </div>
            <button type="button" className="spin-button" onClick={() => setReveal(null)}>
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
