import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { visibleTo } from "../../backend/src/model";
import type { CasinoTable } from "./api";
import { STORAGE } from "./brand";
import { snapshot } from "../harness/fixtures";
import { groupSummaries } from "./groups";
import { parseHash } from "./routes";
import { GamesView } from "./screens/Games";
import { GroupsScreen } from "./screens/Groups";
import { CrewRoute } from "./shell/Shell";
import { TabBar } from "./shell/TabBar";
import { GroupScope, makeStore, StoreContext } from "./store";

const noop = () => undefined;

function render(actor: string, hash: string | null, admin = false, last: string | null = null): string {
  const visible = visibleTo(snapshot, actor, admin);
  const store = makeStore(visible, actor, { status: "ready", offline: false, admin, reload: async () => undefined, apply: noop, signOut: noop });
  const groups = groupSummaries(visible, actor, {}, () => "");
  const screen = hash ? <CrewRoute route={parseHash(hash)} groups={groups} onAdd={noop} /> : <GroupsScreen groups={groups} last={last} />;
  return renderToStaticMarkup(<StoreContext.Provider value={store}>{screen}</StoreContext.Provider>);
}

describe("crew screens for someone outside a group", () => {
  it("lists only my groups, never the one I am not in", () => {
    const html = render("m-lukasz", null);
    expect(html).toContain("Narty · Białka");
    expect(html).toContain("Mieszkanie");
    expect(html).not.toContain("Kawalerski Jaremy");
  });

  it("shows nothing from a foreign group opened by its address", () => {
    const html = render("m-lukasz", "#/g/b-kawalerski");
    expect(html).toContain("Tej grupy tu nie ma");
    expect(html).not.toContain("Zaliczka za domek");
    expect(html).not.toContain("Kawalerski Jaremy");
  });

  it("keeps the admin out of the expenses of a group they only manage", () => {
    const list = render("m-lukasz", null, true);
    expect(list).toContain("Zarządzasz, ale nie należysz");
    expect(list).toContain("Kawalerski Jaremy");
    expect(list).toContain("wydatków tej grupy nie widzisz");
    const board = render("m-lukasz", "#/g/b-kawalerski", true);
    expect(board).toContain("Tej grupy tu nie ma");
    expect(board).not.toContain("Zaliczka za domek");
    for (const page of ["historia", "ekipa", "gry", "gry/losowanie", "gry/kasyno", "losowanie", "kasyno"]) {
      const html = render("m-lukasz", `#/g/b-kawalerski/${page}`, true);
      expect(html).toContain("Tej grupy tu nie ma");
      expect(html).not.toContain("Żetony grupy");
    }
  });

  it("shows the group to its members", () => {
    const html = render("m-ela", "#/g/b-kawalerski");
    expect(html).toContain("Kawalerski Jaremy");
    expect(html).toContain("Zaliczka za domek");
  });

  it("shows only the open group's own expenses and balance", () => {
    const html = render("m-lukasz", "#/g/b-mieszkanie");
    expect(html).toContain("Czynsz za grudzień");
    expect(html).not.toContain("Nocleg, dwie noce");
    expect(html).toContain("Należy ci się");
  });

  it("tells an account with only the journal that it is in no group", () => {
    const html = renderToStaticMarkup(
      <StoreContext.Provider value={makeStore({ ...snapshot, members: [] }, null, { status: "no_profile", offline: false, admin: false, reload: async () => undefined, apply: noop, signOut: noop })}>
        <GroupsScreen groups={[]} />
      </StoreContext.Provider>,
    );
    expect(html).toContain("Nie jesteś w żadnej grupie");
  });
});

const debtsIn = (html: string) => [...html.matchAll(/data-debt="([^"]+)&gt;([^"]+)"/g)].map(match => `${match[1]}>${match[2]}`);

describe("the group's expenses screen", () => {
  it("starts with who owes whom and the settle button, before any expense", () => {
    const html = render("m-lukasz", "#/g/b-narty");
    expect(debtsIn(html)).toEqual(["m-lukasz>m-ela", "m-lukasz>m-jarema", "m-mietek>m-lukasz"]);
    const settle = html.indexOf("Rozlicz się");
    expect(settle).toBeGreaterThan(html.indexOf("data-debt"));
    expect(html.indexOf("Skipassy na trzy dni")).toBeGreaterThan(settle);
  });

  it("lists every expense and payment of the group on the same screen", () => {
    const html = render("m-lukasz", "#/g/b-narty");
    for (const expense of snapshot.expenses.filter(item => item.basketId === "b-narty")) expect(html).toContain(expense.title);
    expect(html).toContain("spłata długu");
    expect(html).not.toContain(">Saldo<");
  });

  it("says what each expense means for me", () => {
    const html = render("m-lukasz", "#/g/b-narty");
    expect(html).toContain("twoja część");
    expect(html).toContain("za innych");
    expect(html).toContain("nie liczy się");
  });

  it("offers no settling while the only debt waits for my confirmation", () => {
    const html = render("m-lukasz", "#/g/b-mieszkanie");
    expect(debtsIn(html)).toEqual(["m-bronia>m-lukasz"]);
    expect(html).toContain("potwierdź odbiór");
    expect(html).not.toContain("Rozlicz się");
  });

  it("keeps the change log one step away", () => {
    expect(render("m-lukasz", "#/g/b-narty")).toContain('href="#/g/b-narty/historia"');
    const log = render("m-lukasz", "#/g/b-narty/historia");
    expect(log).toContain("Dziennik zmian");
    expect(log).toContain("kwestionuje „Grzaniec na górze”");
  });
});

describe("the last group on top of the crew tab", () => {
  const leadName = (html: string) => /id="lead-group-name">([^<]+)</.exec(html)?.[1];

  it("puts the remembered group on top with quick actions", () => {
    const html = render("m-lukasz", null, false, "b-mieszkanie");
    expect(leadName(html)).toBe("Mieszkanie");
    expect(html).toContain("Pozostałe grupy");
    expect(html).toContain('href="#/g/b-mieszkanie"');
    expect(html.indexOf("Mieszkanie")).toBeLessThan(html.indexOf("Narty · Białka"));
  });

  it("never puts a remembered foreign group on top, not even for the admin", () => {
    for (const admin of [false, true]) {
      const html = render("m-lukasz", null, admin, "b-kawalerski");
      expect(leadName(html)).not.toBe("Kawalerski Jaremy");
      expect(html).not.toContain("Zaliczka za domek");
    }
  });

  it("shows only my own transfers of the lead group", () => {
    const html = render("m-lukasz", null, false, "b-narty");
    expect(leadName(html)).toBe("Narty · Białka");
    const debts = debtsIn(html);
    expect(debts.length).toBeGreaterThan(0);
    for (const debt of debts) expect(debt.split(">")).toContain("m-lukasz");
  });

  it("falls back to the group with the latest activity when nothing is remembered", () => {
    const html = render("m-lukasz", null, false, null);
    expect(leadName(html)).toBeTruthy();
  });
});

const table = (ids: string[]): CasinoTable => ({
  roundId: "r1",
  admin: false,
  bets: [],
  spins: [],
  players: ids.map((memberId, index) => ({ memberId, balance: [1840, 960, 1220, 300][index] ?? 0, wagered: 0, won: 0, spins: 3, biggestWin: 100, lastBailout: null })),
});

function games(actor: string, group: string, admin: boolean, loaded = true): string {
  const visible = visibleTo(snapshot, actor, admin);
  const store = makeStore(visible, actor, { status: "ready", offline: false, admin, reload: async () => undefined, apply: noop, signOut: noop });
  const groups = groupSummaries(visible, actor, {}, () => "");
  const members = snapshot.baskets.find(basket => basket.id === group)?.memberIds ?? [];
  return renderToStaticMarkup(
    <StoreContext.Provider value={store}>
      <GroupScope groupId={group}>
        <GamesView groups={groups} recent="casino" table={loaded ? table(members) : null} onTable={noop} />
      </GroupScope>
    </StoreContext.Provider>,
  );
}

describe("games inside the group", () => {
  it("shows the chips ranking and my chips in the group's games section", () => {
    const html = games("m-lukasz", "b-narty", false);
    expect(html).toContain("Żetony grupy");
    expect(html).toContain('aria-current="page">Gry</a>');
    expect(html).toContain("Zagraj dalej");
    expect(html).toContain('href="#/g/b-narty/gry/kasyno"');
    expect(html).toContain("Twoje żetony: 1840");
  });

  it("lists every member of the group in the ranking, and only them", () => {
    const html = games("m-lukasz", "b-narty", false);
    for (const name of ["Ela", "Jarema", "Mietek"]) expect(html).toContain(name);
    expect(html).not.toContain("Tosia");
  });

  it("lets only the admin grant chips", () => {
    const member = games("m-lukasz", "b-narty", false);
    expect(member).not.toContain("Daj wszystkim");
    expect(member).not.toContain("data-member");
    expect(member).not.toContain("Daj albo odejmij");
    expect(member).toContain("Żetony przydziela admin grupy");
    const admin = games("m-lukasz", "b-narty", true);
    expect(admin).toContain("Daj wszystkim");
    expect(admin).toContain('data-member="m-ela"');
    expect(admin).toContain("Daj albo odejmij");
  });

  it("offers no granting before the chips are loaded", () => {
    const html = games("m-lukasz", "b-narty", true, false);
    expect(html).not.toContain("Daj wszystkim");
    expect(html).not.toContain("data-member");
  });
});

describe("the bottom bar", () => {
  const bar = (hash: string, add = true) => renderToStaticMarkup(<TabBar route={parseHash(hash)} onAdd={add ? noop : null} addLabel="Dodaj wydatek" crewBadge={0} />);

  it("has Dzień, Ekipa and Ty, and no games tab", () => {
    const html = bar("#/ekipa");
    expect([...html.matchAll(/class="tab-label">([^<]+)</g)].map(match => match[1])).toEqual(["Dzień", "Ekipa", "Ty"]);
    expect(html).not.toContain("#/gry");
  });

  it("keeps Ekipa lit inside a group's games", () => {
    for (const hash of ["#/g/b-narty/gry", "#/g/b-narty/gry/kasyno", "#/gry"]) expect(bar(hash)).toMatch(/href="#\/ekipa" class="tab on" aria-current="page"/);
  });

  it("hides the plus where there is nothing to add", () => {
    expect(bar("#/g/b-narty/gry", false)).not.toContain("tab-add");
    expect(bar("#/g/b-narty", true)).toContain('aria-label="Dodaj wydatek"');
  });

  it("shows the same bare plus on the crew tab and on the day", () => {
    const plus = (hash: string) => bar(hash).match(/<button.*<\/button>/)?.[0];
    expect(plus("#/g/b-narty")).toContain('class="tab-add" aria-label="Dodaj wydatek"');
    expect(plus("#/g/b-narty")).toBe(plus("#/dzien"));
  });
});

describe("the remembered game on the crew tab", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "localStorage");
  });

  const remember = (game: string | null) => {
    const items = new Map<string, string>(game ? [[STORAGE.lastGame, JSON.stringify({ "b-narty": game })]] : []);
    Object.assign(globalThis, { localStorage: { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => items.set(key, value), removeItem: (key: string) => items.delete(key) } });
  };

  it("offers to play the last game of the lead group, next to all games", () => {
    remember("rocket");
    const html = render("m-lukasz", null, false, "b-narty");
    expect(html).toContain("Zagraj dalej");
    expect(html).toContain('href="#/g/b-narty/gry/rakieta"');
    expect(html).toContain('href="#/g/b-narty/gry"');
  });

  it("links to the group's games when no game is remembered yet", () => {
    remember(null);
    const html = render("m-lukasz", null, false, "b-narty");
    expect(html).not.toContain("Zagraj dalej");
    expect(html).toContain("Gry grupy");
    expect(html).toContain('href="#/g/b-narty/gry"');
  });
});
