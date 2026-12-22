export type Tab = "day" | "crew" | "you";

export type DayView = "today" | "plan" | "notes" | "todos" | "habits";
export type GameName = "wheel" | "casino" | "race" | "rocket" | "blackjack";
export type YouView = "me" | "stats" | "workouts" | "admin";
/** Sekcje grupy w jej podzakładkach. */
export type GroupSection = "board" | "history" | "games" | "people";

export type Route =
  | { tab: "day"; view: DayView }
  | { tab: "day"; view: "note"; note: string }
  | { tab: "day"; view: "new-note"; day: string | null }
  | { tab: "crew"; view: "groups" }
  | { tab: "crew"; view: GroupSection | "trip"; group: string }
  | { tab: "crew"; view: "member"; group: string; member: string }
  | { tab: "crew"; view: "game"; group: string; game: GameName }
  | { tab: "you"; view: YouView };

const DAY_SLUGS: Record<string, DayView> = { plan: "plan", notatki: "notes", zadania: "todos", nawyki: "habits" };
const DAY_PATHS: Record<DayView, string> = { today: "", plan: "/plan", notes: "/notatki", todos: "/zadania", habits: "/nawyki" };
const GAME_SLUGS: Record<string, GameName> = { losowanie: "wheel", kasyno: "casino", wyscig: "race", rakieta: "rocket", blackjack: "blackjack" };
const GAME_PATHS: Record<GameName, string> = { wheel: "losowanie", casino: "kasyno", race: "wyscig", rocket: "rakieta", blackjack: "blackjack" };
const YOU_SLUGS: Record<string, YouView> = { statystyki: "stats", treningi: "workouts", admin: "admin" };
const YOU_PATHS: Record<YouView, string> = { me: "", stats: "/statystyki", workouts: "/treningi", admin: "/admin" };

const SEGMENT = /^[a-z0-9-]{1,40}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const NEW_NOTE = "nowa";

export const DEFAULT_ROUTE: Route = { tab: "day", view: "today" };

export const GAMES: readonly GameName[] = ["wheel", "casino", "race", "rocket", "blackjack"];

export const gameSlug = (game: GameName) => GAME_PATHS[game];

/** Adres gier grupy albo jednej gry w niej. */
export const gamesHref = (group: string, game?: GameName | null) => `#/g/${group}/gry${game ? `/${GAME_PATHS[game]}` : ""}`;

/** Trasa z części po „#”. Nieznany adres to Dzień, bo od niego zaczyna się poranek. */
export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#?\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [first, second, third, fourth] = parts;
  if (first === "dzien" && second === "notatki" && third === NEW_NOTE) return { tab: "day", view: "new-note", day: fourth && DATE.test(fourth) ? fourth : null };
  if (first === "dzien" && second === "notatki" && third && SEGMENT.test(third)) return { tab: "day", view: "note", note: third };
  if (first === "dzien") return { tab: "day", view: (second && DAY_SLUGS[second]) || "today" };
  if (first === "ekipa") return { tab: "crew", view: "groups" };
  if (first === "gry") return { tab: "crew", view: "groups" };
  if (first === "ty") return { tab: "you", view: (second && YOU_SLUGS[second]) || "me" };
  if (first === "admin") return { tab: "you", view: "admin" };
  if (first === "g" && second && SEGMENT.test(second)) {
    const group = second;
    if (!third) return { tab: "crew", view: "board", group };
    if (third === "historia") return { tab: "crew", view: "history", group };
    if (third === "plan") return { tab: "crew", view: "trip", group };
    if (third === "ekipa" && fourth && SEGMENT.test(fourth)) return { tab: "crew", view: "member", group, member: fourth };
    if (third === "ekipa") return { tab: "crew", view: "people", group };
    if (third === "gry") {
      const game = fourth ? GAME_SLUGS[fourth] : undefined;
      return game ? { tab: "crew", view: "game", group, game } : { tab: "crew", view: "games", group };
    }
    const game = GAME_SLUGS[third];
    if (game) return { tab: "crew", view: "game", group, game };
    return { tab: "crew", view: "board", group };
  }
  return DEFAULT_ROUTE;
}

export function hrefOf(route: Route): string {
  switch (route.tab) {
    case "day":
      if (route.view === "note") return `#/dzien${DAY_PATHS.notes}/${route.note}`;
      if (route.view === "new-note") return `#/dzien${DAY_PATHS.notes}/${NEW_NOTE}${route.day ? `/${route.day}` : ""}`;
      return `#/dzien${DAY_PATHS[route.view]}`;
    case "you":
      return `#/ty${YOU_PATHS[route.view]}`;
    case "crew":
      if (route.view === "groups") return "#/ekipa";
      if (route.view === "games") return gamesHref(route.group);
      if (route.view === "game") return gamesHref(route.group, route.game);
      if (route.view === "board") return `#/g/${route.group}`;
      if (route.view === "history") return `#/g/${route.group}/historia`;
      if (route.view === "trip") return `#/g/${route.group}/plan`;
      if (route.view === "member") return `#/g/${route.group}/ekipa/${route.member}`;
      return `#/g/${route.group}/ekipa`;
  }
}

/** Grupa, w której dzieje się bieżący ekran, jeśli jest. */
export function groupOf(route: Route): string | null {
  return "group" in route ? route.group : null;
}

const JOURNAL_SECTIONS: Record<string, string> = {
  day: "#/dzien",
  calendar: "#/dzien/plan",
  habits: "#/dzien/nawyki",
  todo: "#/dzien/zadania",
  notes: "#/dzien/notatki",
  workouts: "#/ty/treningi",
  stats: "#/ty/statystyki",
};

const LEGACY_DAY = "/dzien";

function fromJournal(hash: string): string {
  const section = hash.replace(/^#\/?/, "");
  return JOURNAL_SECTIONS[section] ?? "#/dzien";
}

/** Stara trasa gier w aplikacji (zakładka Gry i gry obok grupy) na nowe miejsce w grupie albo null. */
function legacyGames(hash: string, last: string | null): string | null {
  const parts = hash.replace(/^#?\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "gry") return parts.length === 1 && last && SEGMENT.test(last) ? gamesHref(last) : parts.length === 1 ? "#/ekipa" : null;
  if (parts[0] !== "g" || parts.length !== 3 || !SEGMENT.test(parts[1]!)) return null;
  const game = GAME_SLUGS[parts[2]!];
  return game ? gamesHref(parts[1]!, game) : null;
}

/**
 * Stare adresy, które mają dalej działać:
 *   /dzien/#habits             dawny dziennik pod osobnym adresem
 *   /?next=/dzien/#todo        powrót po logowaniu w dawnym dzienniku
 *   #/admin                    panel admina z dawnych Wydatków
 *   #/gry                      dawna zakładka Gry: gry ostatniej grupy albo lista grup
 *   #/g/<grupa>/kasyno         dawna gra obok grupy: #/g/<grupa>/gry/kasyno
 * Zwraca nowy adres do podmiany w historii albo null, gdy adres jest już aktualny.
 */
export function canonicalUrl(pathname: string, search: string, hash: string, last: string | null = null): string | null {
  const params = new URLSearchParams(search);
  const next = params.get("next");
  if (next && next.startsWith(LEGACY_DAY) && !next.startsWith("//")) {
    const at = next.indexOf("#");
    return `/${at >= 0 ? fromJournal(next.slice(at)) : "#/dzien"}`;
  }
  if (pathname === LEGACY_DAY || pathname.startsWith(`${LEGACY_DAY}/`)) return `/${fromJournal(hash)}`;
  if (hash === "#/admin") return `${pathname}#/ty/admin`;
  const games = legacyGames(hash, last);
  return games ? `${pathname}${games}` : null;
}
