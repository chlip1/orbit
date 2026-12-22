import { STORAGE } from "./brand";
import { GAMES, groupOf, type GameName, type Route } from "./routes";

function readMap(key: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export const seenGroups = () => readMap(STORAGE.seenGroups);

export function markGroupSeen(groupId: string): void {
  try {
    const all = readMap(STORAGE.seenGroups);
    all[groupId] = new Date().toISOString();
    localStorage.setItem(STORAGE.seenGroups, JSON.stringify(all));
    localStorage.setItem(STORAGE.lastGroup, groupId);
  } catch {
    return;
  }
}

export function lastGroup(): string | null {
  try {
    return localStorage.getItem(STORAGE.lastGroup);
  } catch {
    return null;
  }
}

export function rememberGroup(groupId: string): void {
  try {
    localStorage.setItem(STORAGE.lastGroup, groupId);
  } catch {
    return;
  }
}

/** Ostatnio otwarta gra w danej grupie albo null. */
export function lastGame(groupId: string): GameName | null {
  const game = readMap(STORAGE.lastGame)[groupId];
  return game && (GAMES as readonly string[]).includes(game) ? (game as GameName) : null;
}

export function rememberGame(groupId: string, game: GameName): void {
  try {
    const all = readMap(STORAGE.lastGame);
    all[groupId] = game;
    localStorage.setItem(STORAGE.lastGame, JSON.stringify(all));
    localStorage.setItem(STORAGE.lastGroup, groupId);
  } catch {
    return;
  }
}

/** Co zapamiętać po wejściu na ekran grupy: saldo oznacza grupę jako obejrzaną, gra zapisuje się jako ostatnia. */
export function rememberVisit(route: Route): void {
  const group = groupOf(route);
  if (!group) return;
  if (route.tab === "crew" && route.view === "board") markGroupSeen(group);
  else if (route.tab === "crew" && route.view === "game") rememberGame(group, route.game);
  else rememberGroup(group);
}
