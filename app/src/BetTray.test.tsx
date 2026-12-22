import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { visibleTo } from "../../backend/src/model";
import { ME, snapshot } from "../harness/fixtures";
import { BetSpot, BetTray, ReadyButton } from "./BetTray";
import type { GameName } from "./routes";
import { Blackjack } from "./screens/Blackjack";
import { Casino } from "./screens/Casino";
import { Race } from "./screens/Race";
import { Rocket } from "./screens/Rocket";
import { Wheel } from "./screens/Wheel";
import { makeStore, StoreContext } from "./store";
import { GameTop } from "./TablePresence";

const noop = () => undefined;

beforeAll(() => {
  Object.assign(globalThis, { localStorage: { getItem: () => null, setItem: noop, removeItem: noop } });
});

afterAll(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

const store = makeStore(visibleTo(snapshot, ME, false), ME, {
  status: "ready",
  offline: false,
  admin: false,
  reload: async () => undefined,
  apply: noop,
  signOut: noop,
});
const render = (screen: React.ReactNode) =>
  renderToStaticMarkup(<StoreContext.Provider value={store}>{screen}</StoreContext.Provider>);

const tray = (props: Partial<Parameters<typeof BetTray>[0]> = {}) =>
  render(<BetTray left={940} stake={60} chip={50} onChip={noop} canUndo onUndo={noop} onClear={noop} {...props} />);
const button = (html: string, label: string) =>
  html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}</button>`))?.[0] ?? "";

const GAMES: [GameName, typeof Casino][] = [
  ["casino", Casino],
  ["rocket", Rocket],
  ["blackjack", Blackjack],
  ["race", Race],
];

describe("one way to bet in every game", () => {
  it.each(GAMES)("%s has the same chips, balance, stake, undo and clear", (_game, Screen) => {
    const html = render(<Screen scope="b-narty" onBack={noop} />);
    expect(html.match(/class="bet-tray"/g)).toHaveLength(1);
    expect([...html.matchAll(/class="token token-(\d+)/g)].map(match => match[1])).toEqual(["10", "50", "100", "500"]);
    for (const label of ["Saldo", "Stawka", "Cofnij", "Wyczyść"]) expect(html).toContain(label);
  });

  it("shows what is left and what is on the table", () => {
    const html = tray();
    expect(html).toContain(">940</b>");
    expect(html).toContain(">60</b>");
    expect(html).toMatch(/aria-checked="true" class="token token-50 token-on"/);
  });

  it("offers undo and clear only when there is something to take back", () => {
    expect(button(tray(), "Cofnij")).not.toContain("disabled");
    expect(button(tray(), "Wyczyść")).not.toContain("disabled");
    expect(button(tray({ canUndo: false }), "Cofnij")).toContain("disabled");
    expect(button(tray({ stake: 0 }), "Wyczyść")).toContain("disabled");
    expect(button(tray({ locked: true }), "Cofnij")).toContain("disabled");
    expect(button(tray({ locked: true }), "Wyczyść")).toContain("disabled");
  });

  it("dims chips worth more than the balance", () => {
    const html = tray({ left: 60 });
    expect(html).toContain("token-100 token-over");
    expect(html).not.toContain("token-50 token-on token-over");
  });

  it("says on the field what one tap will do", () => {
    expect(render(<BetSpot stake={0} chip={100} onPlace={noop} />)).toContain("Postaw 100");
    expect(render(<BetSpot stake={150} chip={10} onPlace={noop} />)).toContain("Dołóż 10");
    const locked = render(<BetSpot stake={0} chip={10} onPlace={noop} locked lockedText="Zakłady wrócą po locie" />);
    expect(locked).toContain("disabled");
    expect(locked).toContain("Zakłady wrócą po locie");
  });

  it("keeps the ready button in place while chips are being saved", () => {
    const html = render(<ReadyButton ready dirty onClick={noop} />);
    expect(html).toContain("disabled");
    expect(html).toContain("Kładę na stół…");
  });
});

describe("who is at the table", () => {
  const everyone = snapshot.members.map(member => member.id);

  it.each([...GAMES, ["wheel", Wheel] as [GameName, typeof Casino]])(
    "%s has one top row with the way back",
    (_game, Screen) => {
      expect(render(<Screen scope="b-narty" onBack={noop} />)).toMatch(
        /<div class="game-top"><button type="button" class="back">/,
      );
    },
  );

  it("sits in the same row as the way back to the games", () => {
    const html = render(<GameTop onBack={noop} scope="b-narty" game="casino" present={[ME, "m-ela"]} />);
    expect(html).toMatch(/<div class="game-top"><button[^>]*class="back">.*?<\/button><div class="table-presence"/);
    expect(html).toContain('aria-label="Przy stole: ty, Ela"');
    expect(html).not.toContain("presence-more");
  });

  it("shows three faces and counts the rest", () => {
    const html = render(<GameTop onBack={noop} scope="b-narty" game="casino" present={everyone} />);
    expect(html.match(/class="presence-face"/g)).toHaveLength(3);
    expect(html).toContain(`+${everyone.length - 3}`);
  });
});
