import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./design/Icon";
import { api } from "./api";
import { useStore } from "./store";
import { Avatar } from "./ui";

/**
 * Kto siedzi przy stole i co się dzieje: pasek z avatarami obecnych oraz powiadomienia
 * „dołącza do stołu”, „wychodzi”, „klika Gotowy”. Przy wyjściu z gry wypisujemy się ze stołu.
 */

type Toast = { id: number; icon: IconName; text: string };

let lastHere = 0;
/** Meldunek przy stole co ~4 s, a nie przy każdym odświeżeniu (oszczędza zapisy w bazie). */
export function shouldCheckIn(): boolean {
  if (Date.now() - lastHere < 4000) return false;
  lastHere = Date.now();
  return true;
}

type Presence = { scope: string; game: string; present?: string[]; ready?: string[]; label?: string };

const FACES = 3;

export function GameTop({ onBack, ...presence }: Presence & { onBack: () => void }) {
  return (
    <div className="game-top">
      <button type="button" className="back" onClick={onBack}>
        <Icon name="left" />
        Gry
      </button>
      <TablePresence {...presence} />
    </div>
  );
}

export function TablePresence({ scope, game, present, ready = [], label = "Przy stole" }: Presence) {
  const { me, memberById } = useStore();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const known = useRef<Set<string> | null>(null);
  const readyKnown = useRef<Set<string> | null>(null);
  const counter = useRef(0);

  const name = (id: string) => memberById.get(id)?.name ?? "Ktoś";

  function push(icon: IconName, text: string) {
    const id = ++counter.current;
    setToasts(current => [...current.slice(-2), { id, icon, text }]);
    window.setTimeout(() => setToasts(current => current.filter(toast => toast.id !== id)), 3200);
  }

  useEffect(() => {
    if (!present) return;
    const next = new Set(present);
    if (known.current) {
      for (const id of next) if (!known.current.has(id) && id !== me?.id) push("users", `${name(id)} dołącza do stołu`);
      for (const id of known.current) if (!next.has(id) && id !== me?.id) push("logout", `${name(id)} wychodzi`);
    }
    known.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [present?.join(",")]);

  useEffect(() => {
    const next = new Set(ready);
    if (readyKnown.current) for (const id of next) if (!readyKnown.current.has(id) && id !== me?.id) push("hand", `${name(id)} klika „Gotowy”`);
    readyKnown.current = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready.join(",")]);

  // wyjście z gry: wypisujemy się, żeby inni od razu zobaczyli „wychodzi”
  useEffect(() => {
    lastHere = 0;
    return () => {
      void api.leaveTable(scope, game).catch(() => {});
    };
  }, [scope, game]);

  return (
    <>
      {present && present.length > 0 && (
        <div className="table-presence" role="group" aria-label={`${label}: ${present.map(id => (id === me?.id ? "ty" : name(id))).join(", ")}`}>
          <span className="presence-dot" aria-hidden="true" />
          <span className="presence-label">{label}</span>
          <span className="presence-faces">
            {present.slice(0, FACES).map(id => (
              <span key={id} className="presence-face" title={name(id)}>
                <Avatar member={memberById.get(id)} size={24} />
              </span>
            ))}
          </span>
          {present.length > FACES && <span className="presence-more num">+{present.length - FACES}</span>}
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map(toast => (
          <div key={toast.id} className="toast">
            <Icon name={toast.icon} />
            {toast.text}
          </div>
        ))}
      </div>
    </>
  );
}

/**
 * Poczekalnia przed startem: odliczanie (z zegara serwera, u wszystkich tak samo) i na kogo czekamy.
 * Zasady: runda rusza, gdy gotowi są wszyscy przy stole, a najpóźniej po końcu odliczania.
 * Zakład bez „Gotowy” nie gra i żetony wracają.
 */
export function LobbyBanner({
  launchAt,
  now,
  present,
  bettors,
}: {
  launchAt: number | null | undefined;
  now: number | undefined;
  present: string[] | undefined;
  bettors: { memberId: string; ready: boolean }[];
}) {
  const { me, memberById } = useStore();
  const received = useRef({ now: now ?? 0, at: Date.now() });
  if (now !== undefined && now !== received.current.now) received.current = { now, at: Date.now() };
  const [, tick] = useState(0);
  useEffect(() => {
    if (!launchAt) return;
    const timer = window.setInterval(() => tick(value => value + 1), 250);
    return () => window.clearInterval(timer);
  }, [launchAt]);
  if (!launchAt || now === undefined) return null;
  const serverNow = received.current.now + (Date.now() - received.current.at);
  const seconds = Math.max(0, Math.ceil((launchAt - serverNow) / 1000));
  const ready = new Set(bettors.filter(bet => bet.ready).map(bet => bet.memberId));
  const waiting = (present ?? []).filter(id => !ready.has(id) && id !== me?.id).map(id => memberById.get(id)?.name ?? "ktoś");
  const mine = bettors.find(bet => bet.memberId === me?.id);
  const myNote = !mine ? "Postaw i kliknij „Gotowy”, żeby zagrać w tej rundzie." : !mine.ready ? "Kliknij „Gotowy”, inaczej zakład nie zagra i żetony wrócą." : "";
  return (
    <div className="lobby-banner" role="status">
      <span className="lobby-count">{seconds}</span>
      <span>
        Start za {seconds} s{waiting.length ? `, chyba że wcześniej gotowi będą: ${waiting.join(", ")}` : ""}. {myNote}
      </span>
    </div>
  );
}
