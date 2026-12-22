import "./clock";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { visibleTo } from "../../backend/src/model";
import "@/design/tokens.css";
import "@/styles/base.css";
import "@/styles/day.css";
import "@/styles/crew.css";
import "@/styles/games.css";
import { App } from "@/App";
import { STORAGE } from "@/brand";
import { canonicalUrl } from "@/routes";
import { fixtures as dayFixtures } from "./dayFixtures";
import { isJournalPath, mockJournal, type MockJournal } from "./journalMock";
import { emptyCrew, ME, seenGroups, snapshot } from "./fixtures";

/**
 * Jedna aplikacja na atrapie obu API. Parametry:
 *   mode=signin (atrapa Cognito: każde hasło jest startowe) | noprofile (konto tylko z dziennikiem) | empty (pusty dziennik, zero grup) | loading | offline
 *   admin=1          token z grupą admins (domyślnie zwykły członek)
 *   theme=light|dark, clock=07:42, intro=1, still=1 (bez animacji), as=<id> (inny użytkownik)
 *   last=<grupa>|none  ostatnio otwarta grupa na tym telefonie (domyślnie b-narty z ruletką jako ostatnią grą)
 *   game=<gra>|none  ostatnia gra w tej grupie (domyślnie casino)
 *   grantfail=<id>   przydział żetonów tej osobie kończy się błędem sieci (np. „daj wszystkim” w połowie)
 *   safe=1           marginesy iPhone'a z ekranu głównego (wycięcie u góry, pasek u dołu)
 *   groupname=<tekst> inna nazwa grupy b-narty (długie nazwy w nagłówku)
 *   savefail=1       zapisy w dzienniku kończą się błędem sieci
 *   casino=busy      przy ruletce leżą już żetony innych i moje, z historią kilku zakręceń
 *   table=busy       w rakiecie, blackjacku i wyścigu siedzą już inni ze swoimi stawkami
 */
const query = new URLSearchParams(location.search);
const mode = query.get("mode") ?? "full";
const admin = query.get("admin") === "1";
const actor = query.get("as") ?? ME;


const token = `x.${btoa(JSON.stringify({ sub: actor, "cognito:username": actor.replace(/^m-/, "") }))}.x`;
if (mode === "signin") localStorage.removeItem(STORAGE.session);
else localStorage.setItem(STORAGE.session, JSON.stringify({ idToken: token, accessToken: "harness", refreshToken: "harness", expiresAt: Date.now() + 3_600_000 }));

const theme = query.get("theme");
if (theme === "dark" || theme === "light") {
  localStorage.setItem(STORAGE.theme, theme);
  document.documentElement.dataset.theme = theme;
} else localStorage.removeItem(STORAGE.theme);

if (query.get("intro") === "1") localStorage.removeItem(STORAGE.intro);
else localStorage.setItem(STORAGE.intro, "off");
localStorage.setItem(STORAGE.seenGroups, JSON.stringify(seenGroups));
localStorage.setItem(STORAGE.seenComments, JSON.stringify({}));
const last = query.get("last") ?? (mode === "empty" ? "none" : "b-narty");
if (last === "none") {
  localStorage.removeItem(STORAGE.lastGroup);
  localStorage.removeItem(STORAGE.lastGame);
} else {
  localStorage.setItem(STORAGE.lastGroup, last);
  const game = query.get("game") ?? "casino";
  if (game === "none") localStorage.removeItem(STORAGE.lastGame);
  else localStorage.setItem(STORAGE.lastGame, JSON.stringify({ [last]: game }));
}
const canonical = canonicalUrl(location.pathname, location.search, location.hash, last === "none" ? null : last);
if (canonical) history.replaceState(null, "", canonical);
if (query.get("still") === "1") document.documentElement.classList.add("still");
if (query.get("safe") === "1") document.documentElement.style.cssText += "--safe-top: 47px; --safe-bottom: 34px;";

const journal: MockJournal = structuredClone(mode === "empty" ? { ...dayFixtures, todos: [], habits: [], log: {}, notes: [], goals: [], events: [], workouts: [] } : dayFixtures);
const groupName = query.get("groupname");
const crew = mode === "empty" ? emptyCrew : groupName ? { ...snapshot, baskets: snapshot.baskets.map(basket => (basket.id === "b-narty" ? { ...basket, name: groupName } : basket)) } : snapshot;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const players = snapshot.members.map((member, index) => ({ memberId: member.id, balance: [1840, 960, 1220, 300, 0, 500][index] ?? 0, wagered: 0, won: 0, spins: 4 + index, biggestWin: 120 * (index + 1), lastBailout: null }));
type HarnessBet = { type: string; value?: number; numbers?: number[]; amount: number };
type HarnessBets = { memberId: string; bets: HarnessBet[]; total: number; ready: boolean };
const seat = (memberId: string, bets: HarnessBet[], ready = false): HarnessBets => ({ memberId, bets, total: bets.reduce((sum, bet) => sum + bet.amount, 0), ready });
const busyCasino = query.get("casino") === "busy";
const table = {
  now: Date.now(),
  roundId: "r1",
  admin,
  players,
  bets: busyCasino
    ? [
        seat("m-ela", [{ type: "straight", value: 17, amount: 100 }, { type: "numbers", numbers: [8, 11], amount: 50 }, { type: "red", amount: 100 }], true),
        seat("m-jarema", [{ type: "numbers", numbers: [13, 14, 16, 17], amount: 50 }, { type: "dozen", value: 2, amount: 100 }, { type: "numbers", numbers: [0, 1, 2, 3], amount: 10 }]),
        seat(actor, [{ type: "straight", value: 17, amount: 50 }, { type: "numbers", numbers: [19, 20, 21], amount: 50 }, { type: "numbers", numbers: [28, 29, 30, 31, 32, 33], amount: 100 }, { type: "column", value: 3, amount: 50 }]),
      ]
    : ([] as HarnessBets[]),
  spins: busyCasino ? [32, 0, 17, 8, 23, 4, 11, 29, 14, 36, 2, 19, 26, 5, 30].map((number, index) => ({ id: `s${index}`, at: new Date(Date.now() - index * 90_000).toISOString(), number, results: [] })) : [],
  present: busyCasino ? [actor, "m-ela", "m-jarema"] : [actor],
};

const busyTable = query.get("table") === "busy";
const presentAtTable = busyTable ? snapshot.members.slice(0, 5).map(member => member.id) : [actor];
const rocketBet = (memberId: string, amount: number, auto: number | null = null, ready = false) => ({ memberId, amount, auto, ready, cashout: null, returned: null });
const bjSeat = (memberId: string, bet: number, ready = false) => ({ memberId, bet, ready, hands: [] });
type HarnessRaceBet = { runnerId: string; kind: string; amount: number };
const raceRow = (memberId: string, bets: HarnessRaceBet[], ready = false) => ({ memberId, bets, total: bets.reduce((sum, bet) => sum + bet.amount, 0), ready });
let rocketBets = busyTable ? [rocketBet("m-ela", 100, 2, true)] : [];
let bjSeats = busyTable ? [bjSeat("m-ela", 100, true)] : [];
let raceBets = busyTable ? [raceRow("m-ela", [{ runnerId: "m-jarema", kind: "win", amount: 100 }], true)] : [];
const charge = (before: number, after: number) => {
  const row = players.find(item => item.memberId === actor);
  if (!row || row.balance + before - after < 0) return false;
  row.balance += before - after;
  return true;
};
const upsert = <T extends { memberId: string }>(rows: T[], next: T | null): T[] => {
  const at = rows.findIndex(row => row.memberId === actor);
  if (!next) return rows.filter(row => row.memberId !== actor);
  return at < 0 ? [...rows, next] : rows.map((row, index) => (index === at ? next : row));
};
const mark = <T extends { memberId: string; ready: boolean }>(rows: T[], ready: boolean): T[] => rows.map(row => (row.memberId === actor ? { ...row, ready } : row));
const tooFew = () => json({ error: "not_enough_chips" }, 400);

const journalPayloads: Record<string, () => unknown> = {
  "/todos": () => ({ todos: journal.todos }),
  "/habits": () => ({ habits: journal.habits }),
  "/habits/log": () => ({ log: journal.log }),
  "/notes": () => ({ notes: journal.notes }),
  "/goals": () => ({ goals: journal.goals }),
  "/events": () => ({ events: journal.events }),
  "/me": () => ({ features: journal.features }),
  "/workouts": () => ({ sessions: journal.workouts }),
};

const mocked = mockJournal(journal);

window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  if (mode === "offline") throw new TypeError("Failed to fetch");
  if (mode === "loading") return new Promise<Response>(() => undefined);
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("cognito-idp")) {
    const target = String((init?.headers as Record<string, string> | undefined)?.["x-amz-target"] ?? "");
    const tokens = { IdToken: token, AccessToken: "harness", RefreshToken: "harness", ExpiresIn: 3600 };
    if (target.endsWith("InitiateAuth")) return json({ ChallengeName: "NEW_PASSWORD_REQUIRED", Session: "harness", ChallengeParameters: { USER_ID_FOR_SRP: actor.replace(/^m-/, "") } });
    return json({ AuthenticationResult: tokens });
  }
  const path = url.replace(/^.*\/v1/, "").replace(/\?.*$/, "");
  const method = init?.method ?? "GET";
  if (path === "/state") {
    if (mode === "noprofile" || !crew.members.some(member => member.id === actor)) return json({ error: "no_profile" }, 403);
    return json({ ...visibleTo(crew, actor, admin), meId: actor, admin });
  }
  if (journalPayloads[path] && method === "GET") return json(journalPayloads[path]!());
  if (method !== "GET" && query.get("savefail") === "1" && isJournalPath(path)) throw new TypeError("Failed to fetch");
  const reply = isJournalPath(path) ? mocked(method, path, init?.body ? JSON.parse(String(init.body)) : {}) : null;
  if (reply) return reply.status === 204 ? new Response(null, { status: 204 }) : json(reply.body, reply.status);
  if (/^\/casino\/[^/]+\/grant$/.test(path) && method === "POST") {
    const { memberId, amount } = JSON.parse(String(init?.body ?? "{}")) as { memberId: string; amount: number };
    await new Promise(done => window.setTimeout(done, 320));
    if (memberId === query.get("grantfail")) return json({ error: "offline" }, 503);
    const row = table.players.find(item => item.memberId === memberId);
    if (!row) return json({ error: "unknown_member" }, 400);
    if (row.balance + amount < 0) return json({ error: "not_enough_chips" }, 400);
    row.balance += amount;
    return json(table);
  }
  if (/^\/casino\/[^/]+\/bets$/.test(path) && method === "PUT") {
    const { bets } = JSON.parse(String(init?.body ?? "{}")) as { bets: HarnessBet[] };
    const next = seat(actor, bets);
    if (!charge(table.bets.find(row => row.memberId === actor)?.total ?? 0, next.total)) return tooFew();
    table.bets = [...table.bets.filter(row => row.memberId !== actor), ...(bets.length ? [next] : [])];
    return json(table);
  }
  if (/^\/(casino|rocket|blackjack|race)\/[^/]+\/ready$/.test(path) && method === "POST") {
    const { ready } = JSON.parse(String(init?.body ?? "{}")) as { ready: boolean };
    table.bets = mark(table.bets, ready && path.startsWith("/casino")) as HarnessBets[];
    if (path.startsWith("/rocket")) rocketBets = mark(rocketBets, ready);
    if (path.startsWith("/blackjack")) bjSeats = mark(bjSeats, ready);
    if (path.startsWith("/race")) raceBets = mark(raceBets, ready);
  }
  if (/^\/rocket\/[^/]+\/bet$/.test(path) && method === "PUT") {
    const { amount, auto } = JSON.parse(String(init?.body ?? "{}")) as { amount: number; auto: number | null };
    if (!charge(rocketBets.find(row => row.memberId === actor)?.amount ?? 0, amount)) return tooFew();
    rocketBets = upsert(rocketBets, amount ? rocketBet(actor, amount, auto) : null);
  }
  if (/^\/blackjack\/[^/]+\/bet$/.test(path) && method === "PUT") {
    const { amount } = JSON.parse(String(init?.body ?? "{}")) as { amount: number };
    if (!charge(bjSeats.find(row => row.memberId === actor)?.bet ?? 0, amount)) return tooFew();
    bjSeats = upsert(bjSeats, amount ? bjSeat(actor, amount) : null);
  }
  if (/^\/race\/[^/]+\/bets$/.test(path) && method === "PUT") {
    const { bets } = JSON.parse(String(init?.body ?? "{}")) as { bets: HarnessRaceBet[] };
    const next = raceRow(actor, bets);
    if (!charge(raceBets.find(row => row.memberId === actor)?.total ?? 0, next.total)) return tooFew();
    raceBets = upsert(raceBets, bets.length ? next : null);
  }
  if (/^\/casino\//.test(path)) return json(table);
  if (/^\/wheel\//.test(path)) return json({ now: Date.now(), spins: [], present: [actor] });
  if (/^\/rocket\//.test(path)) return json({ ...table, now: Date.now(), present: presentAtTable, bets: rocketBets, k: 1, phase: "betting", startAt: null, hash: null, history: [1.42, 3.1, 1.05, 7.8, 2.2], last: null });
  if (/^\/blackjack\//.test(path)) return json({ ...table, now: Date.now(), present: presentAtTable, version: 1, phase: "betting", shoeLeft: 300, shoeSize: 312, seats: bjSeats, dealer: [], dealerTotal: 0, turn: null, deadline: null, last: null });
  if (/^\/race\//.test(path)) return json({ ...table, present: presentAtTable, bets: raceBets, runners: snapshot.members.slice(0, 4).map(member => member.id), races: [] });
  if (/^\/trip\//.test(path)) return json({ error: "no_trip" }, 404);
  if (path === "/receipts" && method === "POST") return json({ uploadUrl: "/harness-upload", receiptKey: `media/receipts/${actor}/nowy.jpg` });
  if (url === "/harness-upload") return new Response(null, { status: 200 });
  if (method !== "GET") return json({ error: "harness_read_only" }, 400);
  return json({ error: "no_route" }, 404);
}) as typeof fetch;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

window.setTimeout(() => {
  const width = window.innerWidth;
  const describe = (element: Element) => {
    const cls = (element.getAttribute("class") ?? "").split(" ").filter(Boolean).slice(0, 3).join(".");
    const text = (element.textContent ?? "").trim().slice(0, 28).replace(/\s+/g, " ");
    return `${element.tagName.toLowerCase()}${cls ? `.${cls}` : ""}${text ? ` "${text}"` : ""}`;
  };
  const inScroller = (element: Element) => {
    for (let node = element.parentElement; node; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowX;
      if (overflow === "auto" || overflow === "scroll") return true;
    }
    return false;
  };
  const visible = (element: HTMLElement) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
  };
  const overflowing = [...document.querySelectorAll<HTMLElement>("body *")].filter(element => {
    if (!visible(element) || inScroller(element)) return false;
    const box = element.getBoundingClientRect();
    return box.right > width + 1 || box.left < -1;
  });
  const small = [...document.querySelectorAll<HTMLElement>("button, a, input, select, textarea, [role=checkbox], [role=switch]")].filter(element => {
    if (!visible(element) || element.closest(".week-grid, .month, .tgrid, .history-grid, .year")) return false;
    const label = element.closest("label");
    if (label && label.getBoundingClientRect().height >= 43.5) return false;
    const box = element.getBoundingClientRect();
    return box.width < 43.5 || box.height < 43.5;
  });
  const lines = [
    `viewport=${width} scrollWidth=${document.documentElement.scrollWidth}`,
    `OVERFLOW ${overflowing.length}`,
    ...overflowing.slice(0, 10).map(element => `  ${describe(element)}`),
    `SMALL TARGETS ${small.length}`,
    ...small.slice(0, 20).map(element => {
      const box = element.getBoundingClientRect();
      return `  ${Math.round(box.width)}x${Math.round(box.height)} ${describe(element)}`;
    }),
  ];
  const report = document.createElement("pre");
  report.id = "audit";
  report.hidden = true;
  report.textContent = lines.join("\n");
  document.body.appendChild(report);
}, 1600);
