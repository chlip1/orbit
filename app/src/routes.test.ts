import { describe, expect, it } from "vitest";
import { canonicalUrl, gamesHref, hrefOf, parseHash, type Route } from "./routes";

describe("routes", () => {
  it("opens the day by default", () => {
    expect(parseHash("")).toEqual({ tab: "day", view: "today" });
    expect(parseHash("#/")).toEqual({ tab: "day", view: "today" });
    expect(parseHash("#/cokolwiek")).toEqual({ tab: "day", view: "today" });
  });

  it("parses every tab", () => {
    expect(parseHash("#/dzien/plan")).toEqual({ tab: "day", view: "plan" });
    expect(parseHash("#/dzien/notatki")).toEqual({ tab: "day", view: "notes" });
    expect(parseHash("#/dzien/zadania")).toEqual({ tab: "day", view: "todos" });
    expect(parseHash("#/dzien/nawyki")).toEqual({ tab: "day", view: "habits" });
    expect(parseHash("#/ekipa")).toEqual({ tab: "crew", view: "groups" });
    expect(parseHash("#/ty")).toEqual({ tab: "you", view: "me" });
    expect(parseHash("#/ty/statystyki")).toEqual({ tab: "you", view: "stats" });
    expect(parseHash("#/ty/treningi")).toEqual({ tab: "you", view: "workouts" });
    expect(parseHash("#/ty/admin")).toEqual({ tab: "you", view: "admin" });
  });

  it("gives every note its own address, so the back gesture closes it", () => {
    expect(parseHash("#/dzien/notatki/0f8c-1")).toEqual({ tab: "day", view: "note", note: "0f8c-1" });
    expect(parseHash("#/dzien/notatki/nowa")).toEqual({ tab: "day", view: "new-note", day: null });
    expect(parseHash("#/dzien/notatki/nowa/2026-12-21")).toEqual({ tab: "day", view: "new-note", day: "2026-12-21" });
    expect(parseHash("#/dzien/notatki/nowa/kiedys")).toEqual({ tab: "day", view: "new-note", day: null });
    expect(parseHash("#/dzien/notatki/<x>")).toEqual({ tab: "day", view: "notes" });
  });

  it("keeps the old group addresses of the expenses app", () => {
    expect(parseHash("#/g/b-narty")).toEqual({ tab: "crew", view: "board", group: "b-narty" });
    expect(parseHash("#/g/all")).toEqual({ tab: "crew", view: "board", group: "all" });
    expect(parseHash("#/g/b-narty/historia")).toEqual({ tab: "crew", view: "history", group: "b-narty" });
    expect(parseHash("#/g/b-narty/ekipa")).toEqual({ tab: "crew", view: "people", group: "b-narty" });
    expect(parseHash("#/g/b-narty/ekipa/m-ela")).toEqual({ tab: "crew", view: "member", group: "b-narty", member: "m-ela" });
    expect(parseHash("#/g/b-narty/plan")).toEqual({ tab: "crew", view: "trip", group: "b-narty" });
    expect(parseHash("#/admin")).toEqual({ tab: "you", view: "admin" });
  });

  it("puts the games inside the group, under the crew tab", () => {
    expect(parseHash("#/g/b-narty/gry")).toEqual({ tab: "crew", view: "games", group: "b-narty" });
    expect(parseHash("#/g/b-narty/gry/kasyno")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "casino" });
    expect(parseHash("#/g/b-narty/gry/wyscig")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "race" });
    expect(parseHash("#/g/b-narty/gry/rakieta")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "rocket" });
    expect(parseHash("#/g/b-narty/gry/blackjack")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "blackjack" });
    expect(parseHash("#/g/b-narty/gry/losowanie")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "wheel" });
    expect(parseHash("#/g/b-narty/gry/poker")).toEqual({ tab: "crew", view: "games", group: "b-narty" });
    expect(gamesHref("b-narty")).toBe("#/g/b-narty/gry");
    expect(gamesHref("b-narty", "casino")).toBe("#/g/b-narty/gry/kasyno");
  });

  it("still opens the old game addresses, in the group", () => {
    expect(parseHash("#/gry")).toEqual({ tab: "crew", view: "groups" });
    expect(parseHash("#/g/b-narty/kasyno")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "casino" });
    expect(parseHash("#/g/b-narty/losowanie")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "wheel" });
    expect(parseHash("#/g/b-narty/rakieta")).toEqual({ tab: "crew", view: "game", group: "b-narty", game: "rocket" });
  });

  it("has no games tab", () => {
    for (const hash of ["#/gry", "#/g/b-1/gry", "#/g/b-1/gry/kasyno", "#/g/b-1/kasyno"]) expect(parseHash(hash).tab).toBe("crew");
  });

  it("rejects group ids that could not exist", () => {
    expect(parseHash("#/g/..%2F..")).toEqual({ tab: "day", view: "today" });
    expect(parseHash("#/g/<script>")).toEqual({ tab: "day", view: "today" });
  });

  it("round-trips every route through its address", () => {
    const routes: Route[] = [
      { tab: "day", view: "today" },
      { tab: "day", view: "plan" },
      { tab: "day", view: "notes" },
      { tab: "day", view: "todos" },
      { tab: "day", view: "habits" },
      { tab: "day", view: "note", note: "0f8c-1" },
      { tab: "day", view: "new-note", day: null },
      { tab: "day", view: "new-note", day: "2026-12-21" },
      { tab: "crew", view: "groups" },
      { tab: "crew", view: "board", group: "b-1" },
      { tab: "crew", view: "history", group: "b-1" },
      { tab: "crew", view: "people", group: "b-1" },
      { tab: "crew", view: "trip", group: "b-1" },
      { tab: "crew", view: "member", group: "b-1", member: "m-1" },
      { tab: "crew", view: "games", group: "b-1" },
      { tab: "crew", view: "games", group: "all" },
      { tab: "crew", view: "game", group: "b-1", game: "wheel" },
      { tab: "crew", view: "game", group: "b-1", game: "casino" },
      { tab: "crew", view: "game", group: "b-1", game: "race" },
      { tab: "crew", view: "game", group: "b-1", game: "rocket" },
      { tab: "crew", view: "game", group: "b-1", game: "blackjack" },
      { tab: "you", view: "me" },
      { tab: "you", view: "stats" },
      { tab: "you", view: "workouts" },
      { tab: "you", view: "admin" },
    ];
    for (const route of routes) expect(parseHash(hrefOf(route))).toEqual(route);
  });
});

describe("old addresses", () => {
  it("sends every section of the old journal to its new place", () => {
    expect(canonicalUrl("/dzien/", "", "")).toBe("/#/dzien");
    expect(canonicalUrl("/dzien", "", "")).toBe("/#/dzien");
    expect(canonicalUrl("/dzien/", "", "#day")).toBe("/#/dzien");
    expect(canonicalUrl("/dzien/", "", "#calendar")).toBe("/#/dzien/plan");
    expect(canonicalUrl("/dzien/", "", "#habits")).toBe("/#/dzien/nawyki");
    expect(canonicalUrl("/dzien/", "", "#todo")).toBe("/#/dzien/zadania");
    expect(canonicalUrl("/dzien/", "", "#notes")).toBe("/#/dzien/notatki");
    expect(canonicalUrl("/dzien/", "", "#workouts")).toBe("/#/ty/treningi");
    expect(canonicalUrl("/dzien/", "", "#stats")).toBe("/#/ty/statystyki");
    expect(canonicalUrl("/dzien/index.html", "", "#nieznane")).toBe("/#/dzien");
  });

  it("follows the old sign-in return to the journal, and nothing else", () => {
    expect(canonicalUrl("/", `?next=${encodeURIComponent("/dzien/#habits")}`, "")).toBe("/#/dzien/nawyki");
    expect(canonicalUrl("/", `?next=${encodeURIComponent("/dzien/")}`, "")).toBe("/#/dzien");
    expect(canonicalUrl("/", `?next=${encodeURIComponent("https://evil.example/dzien/")}`, "")).toBeNull();
    expect(canonicalUrl("/", `?next=${encodeURIComponent("//evil.example/dzien/")}`, "")).toBeNull();
  });

  it("moves the old admin panel under Ty and leaves current addresses alone", () => {
    expect(canonicalUrl("/", "", "#/admin")).toBe("/#/ty/admin");
    expect(canonicalUrl("/", "", "#/g/b-narty/historia")).toBeNull();
    expect(canonicalUrl("/", "", "#/dzien")).toBeNull();
    expect(canonicalUrl("/", "", "")).toBeNull();
  });

  it("sends the old games tab to the games of the remembered group, or to the groups", () => {
    expect(canonicalUrl("/", "", "#/gry", "b-narty")).toBe("/#/g/b-narty/gry");
    expect(canonicalUrl("/", "", "#/gry", null)).toBe("/#/ekipa");
    expect(canonicalUrl("/", "", "#/gry", "../evil")).toBe("/#/ekipa");
    expect(canonicalUrl("/", "", "#/gry/", "b-narty")).toBe("/#/g/b-narty/gry");
  });

  it("moves every old game address into the group's games", () => {
    const old: Record<string, string> = { losowanie: "losowanie", kasyno: "kasyno", wyscig: "wyscig", rakieta: "rakieta", blackjack: "blackjack" };
    for (const [from, to] of Object.entries(old)) expect(canonicalUrl("/", "", `#/g/b-narty/${from}`, "b-mieszkanie")).toBe(`/#/g/b-narty/gry/${to}`);
    expect(canonicalUrl("/", "", "#/g/b-narty/gry", "b-mieszkanie")).toBeNull();
    expect(canonicalUrl("/", "", "#/g/b-narty/gry/kasyno")).toBeNull();
    expect(canonicalUrl("/", "", "#/g/b-narty/ekipa")).toBeNull();
    expect(canonicalUrl("/", "", "#/g/<x>/kasyno")).toBeNull();
  });
});
