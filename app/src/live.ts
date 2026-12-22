import { useEffect, useRef, useState } from "react";
import { validSession } from "./auth";

/**
 * Połączenie na żywo z grami (WebSocket). Jedno na całą apkę, w jednym „pokoju” naraz (grupa + gra).
 * Serwer wysyła „changed” po każdej zmianie stołu, a obecność przy stole bierze z tego połączenia.
 * Schowanie apki zamyka połączenie (inni od razu widzą, że wyszliśmy); powrót łączy na nowo.
 */

const URL = import.meta.env.VITE_WS_URL as string | undefined;
const PING_MS = 25_000;

type Room = { scope: string; game: string };
/** Sygnał z serwera; „crash” niesie wynik wybuchu rakiety w chwili wybuchu. */
export type Signal = { type?: string; scope?: string; game?: string; crash?: { roundId: string; crash: number } };
type Listener = (message: Signal) => void;

let socket: WebSocket | null = null;
let room: Room | null = null;
let open = false;
let retries = 0;
let pinger = 0;
let reconnectTimer = 0;
const listeners = new Set<Listener>();
const statusListeners = new Set<(open: boolean) => void>();

function setOpen(value: boolean) {
  open = value;
  for (const listener of statusListeners) listener(value);
}

function send(body: unknown) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(body));
}

function notify(message: Signal) {
  for (const listener of listeners) listener(message);
}

async function connect() {
  if (!URL || !room || socket || document.visibilityState !== "visible") return;
  const session = await validSession().catch(() => null);
  if (!session || !room || socket) return;
  const ws = new WebSocket(`${URL}?token=${encodeURIComponent(session.idToken)}`);
  socket = ws;
  ws.onopen = () => {
    retries = 0;
    if (room) send({ action: "join", ...room });
    window.clearInterval(pinger);
    pinger = window.setInterval(() => send({ action: "ping" }), PING_MS);
  };
  ws.onmessage = event => {
    let message: Signal = {};
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (message.type === "joined") setOpen(true);
    if ((message.type === "changed" || message.type === "joined") && room && message.scope === room.scope && message.game === room.game) notify(message);
  };
  ws.onclose = () => {
    if (socket === ws) socket = null;
    window.clearInterval(pinger);
    setOpen(false);
    // ponowne łączenie: 1 s, 2 s, 4 s… do 30 s, tylko gdy dalej siedzimy w grze i apka jest na wierzchu
    if (room && document.visibilityState === "visible") {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => void connect(), Math.min(30_000, 1000 * 2 ** retries++));
    }
  };
}

function disconnect() {
  window.clearTimeout(reconnectTimer);
  window.clearInterval(pinger);
  const ws = socket;
  socket = null;
  setOpen(false);
  ws?.close();
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void connect();
    else disconnect();
  });
}

function enter(next: Room) {
  room = next;
  if (socket?.readyState === WebSocket.OPEN) send({ action: "join", ...next });
  else void connect();
}

function exit(left: Room) {
  if (room?.scope !== left.scope || room?.game !== left.game) return;
  room = null;
  send({ action: "leave" });
  disconnect();
}

/**
 * Stan stołu gry: pobiera go od razu, po każdym sygnale z serwera i po powrocie do apki.
 * Bez połączenia na żywo odpytuje co interval() ms (zapas); z połączeniem tylko co 15 s dla pewności.
 */
export function useTableFeed<T>(options: {
  scope: string;
  game: string;
  load: (checkIn: boolean) => Promise<T>;
  onData: (data: T) => void;
  onError: (cause: unknown) => void;
  interval: () => number;
  /** sygnał z serwera, zanim przyjdzie świeży stan */
  onSignal?: (message: Signal) => void;
  /** odpytywanie dla pewności przy działającym połączeniu (domyślnie co 15 s) */
  liveInterval?: () => number;
}): { live: boolean; refresh: () => void } {
  const [live, setLive] = useState(open);
  const latest = useRef(options);
  latest.current = options;
  const refreshRef = useRef<() => void>(() => {});

  useEffect(() => {
    const { scope, game } = options;
    let stop = false;
    let timer = 0;
    let inFlight = false;
    let again = false;
    let lastCheckIn = 0;

    const tick = async () => {
      window.clearTimeout(timer);
      if (stop) return;
      if (inFlight) {
        again = true;
        return;
      }
      if (document.visibilityState === "visible") {
        inFlight = true;
        // meldunek przez HTTP tylko bez połączenia na żywo
        const checkIn = !open && Date.now() - lastCheckIn > 4000;
        if (checkIn) lastCheckIn = Date.now();
        try {
          const data = await latest.current.load(checkIn);
          if (!stop) latest.current.onData(data);
        } catch (cause) {
          if (!stop) latest.current.onError(cause);
        }
        inFlight = false;
        if (again) {
          again = false;
          void tick();
          return;
        }
      }
      if (!stop) timer = window.setTimeout(tick, open ? latest.current.liveInterval?.() ?? 15_000 : latest.current.interval());
    };
    refreshRef.current = () => void tick();

    const onChange = (message: Signal) => {
      latest.current.onSignal?.(message);
      void tick();
    };
    const onStatus = (value: boolean) => {
      setLive(value);
      if (!value) void tick();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    listeners.add(onChange);
    statusListeners.add(onStatus);
    document.addEventListener("visibilitychange", onVisible);
    enter({ scope, game });
    void tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
      listeners.delete(onChange);
      statusListeners.delete(onStatus);
      document.removeEventListener("visibilitychange", onVisible);
      exit({ scope, game });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.scope, options.game]);

  return { live, refresh: () => refreshRef.current() };
}
