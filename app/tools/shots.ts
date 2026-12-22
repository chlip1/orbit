import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { chromium, webkit, type Page } from "playwright";

type Step = { click?: string; tap?: string; tapEach?: string; fill?: [string, string]; receipt?: boolean; pause?: number };
type Screen = {
  name: string;
  hash?: string;
  query?: string;
  still?: boolean;
  wait?: number;
  scroll?: number;
  reveal?: string;
  width?: number;
  height?: number;
  touch?: boolean;
  steps?: Step[];
};

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const site = join(root, "dist-harness");
const out = resolve(root, process.env.ENGINE === "webkit" ? "../design/shots/app-webkit" : "../design/shots/app");
const [only] = process.argv.slice(2);
const WORKERS = 4;
const engine = process.env.ENGINE === "webkit" ? webkit : chromium;

const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const RECEIPT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160"><rect width="120" height="160" fill="#f4f1e8"/><g fill="#9a978d"><rect x="16" y="20" width="70" height="8"/><rect x="16" y="40" width="88" height="5"/><rect x="16" y="54" width="60" height="5"/><rect x="16" y="68" width="76" height="5"/><rect x="16" y="120" width="88" height="10"/></g></svg>`;

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname);
  if (path.startsWith("/media/")) {
    response.writeHead(200, { "content-type": "image/svg+xml" });
    response.end(RECEIPT);
    return;
  }
  try {
    const body = await readFile(join(site, path === "/" ? "app.html" : path));
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise<void>(done => server.listen(0, done));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/app.html`;

const KEY_LABELS: Record<string, string> = { ",": "Przecinek", "00": "Dwa zera" };
const keypad = (amount: string): Step[] => (amount === "00" ? ["00"] : [...amount]).map(key => ({ click: `.keypad button[aria-label="${KEY_LABELS[key] ?? key}"]` }));

const SCREENS: Screen[] = [
  { name: "login", query: "mode=signin" },
  { name: "login-nowe-haslo", query: "mode=signin", steps: [{ fill: ['input[autocomplete="username"]', "tosia"] }, { fill: ['input[autocomplete="current-password"]', "abcd-efgh-jkmn-pqrs-tuv2"] }, { click: ".signin .btn.primary", pause: 300 }] },
  { name: "intro-a", hash: "/dzien", query: "intro=1", still: false, wait: 380 },
  { name: "intro-b", hash: "/dzien", query: "intro=1", still: false, wait: 900 },
  { name: "dzien", hash: "/dzien" },
  { name: "dzien-plan", hash: "/dzien/plan" },
  { name: "dzien-notatki", hash: "/dzien/notatki" },
  { name: "dzien-zadania", hash: "/dzien/zadania" },
  { name: "dzien-nawyki", hash: "/dzien/nawyki" },
  { name: "dzien-dodaj", hash: "/dzien", steps: [{ click: ".tab-add" }] },
  { name: "dzien-pusty", hash: "/dzien", query: "mode=empty" },
  { name: "dzien-pusty-iphone", hash: "/dzien", query: "mode=empty&safe=1" },
  { name: "dzien-pusty-320", hash: "/dzien", query: "mode=empty", width: 320, height: 568 },
  { name: "dzien-pusty-dodaj", hash: "/dzien", query: "mode=empty", steps: [{ click: ".tab-add" }] },
  { name: "dzien-pusty-zadania", hash: "/dzien/zadania", query: "mode=empty" },
  { name: "dzien-pusty-nawyki", hash: "/dzien/nawyki", query: "mode=empty" },
  { name: "dzien-pusty-notatki", hash: "/dzien/notatki", query: "mode=empty" },
  { name: "dzien-pusty-plan", hash: "/dzien/plan", query: "mode=empty" },
  { name: "dzien-wczoraj", hash: "/dzien/plan", steps: [{ click: ".wa-day:first-child .wa-head" }] },
  { name: "dzien-jutro", hash: "/dzien/plan", steps: [{ click: ".wa-day:nth-child(3) .wa-head" }] },
  { name: "dzien-poludnie", hash: "/dzien", query: "clock=11:30" },
  { name: "dzien-wieczor", hash: "/dzien", query: "clock=21:10", scroll: 330 },
  { name: "dzien-nowe-zadanie", hash: "/dzien", steps: [{ click: ".tab-add" }, { click: ".kinds li:nth-child(1) .kind" }] },
  { name: "dzien-nowy-nawyk", hash: "/dzien", steps: [{ click: ".tab-add" }, { click: ".kinds li:nth-child(2) .kind" }] },
  { name: "dzien-nowe-wydarzenie", hash: "/dzien", steps: [{ click: ".tab-add" }, { click: ".kinds li:nth-child(4) .kind" }] },
  { name: "dzien-nowa-notatka", hash: "/dzien/notatki/nowa" },
  { name: "dzien-notatka", hash: "/dzien/notatki/n2" },
  { name: "dzien-notatka-podglad", hash: "/dzien/notatki/n2", steps: [{ click: ".note-date .link" }] },
  { name: "dzien-notatka-iphone", hash: "/dzien/notatki/n2", query: "safe=1" },
  { name: "dzien-notatka-blad", hash: "/dzien/notatki/n2", query: "savefail=1", steps: [{ fill: [".note-grow textarea", "Rozmowa o wdrożeniu."], pause: 1200 }] },
  { name: "dzien-edycja-zadania", hash: "/dzien", steps: [{ click: "[aria-labelledby=sec-todos] .item:nth-child(1) .item-open" }] },
  { name: "dzien-edycja-nawyku", hash: "/dzien", steps: [{ click: "[aria-labelledby=sec-habits] .item:nth-child(3) .item-open" }] },
  { name: "dzien-edycja-nawyku-320", hash: "/dzien", width: 320, height: 568, steps: [{ click: "[aria-labelledby=sec-habits] .item:nth-child(3) .item-open" }] },
  { name: "dzien-usun-nawyk", hash: "/dzien", steps: [{ click: "[aria-labelledby=sec-habits] .item:nth-child(3) .item-open" }, { click: ".sheet .btn.danger" }] },
  { name: "dzien-odhaczone", hash: "/dzien", steps: [{ click: "[aria-labelledby=sec-habits] .item:nth-child(2) .check", pause: 500 }] },
  { name: "dzien-usuniete", hash: "/dzien", steps: [{ click: "[aria-labelledby=sec-todos] .item:nth-child(2) .item-open" }, { click: ".sheet .btn.danger", pause: 500 }] },
  { name: "dzien-320", hash: "/dzien", width: 320, height: 568 },
  { name: "dzien-przewiniecie", hash: "/dzien", scroll: 560 },
  { name: "ekipa-grupy", hash: "/ekipa" },
  { name: "ekipa-wybor-grupy", hash: "/ekipa", query: "last=none", steps: [{ click: ".tab-add" }] },
  { name: "ekipa-szybki-wydatek", hash: "/ekipa", steps: [{ click: ".tab-add" }] },
  { name: "ekipa-pierwszy-raz", hash: "/ekipa", query: "last=none" },
  { name: "grupa", hash: "/g/b-narty" },
  { name: "grupa-przewiniecie", hash: "/g/b-narty", scroll: 760 },
  { name: "grupa-przelacz", hash: "/g/b-narty", steps: [{ click: ".group-pick" }] },
  { name: "grupa-iphone", hash: "/g/b-narty", query: "safe=1" },
  { name: "grupa-iphone-przewiniecie", hash: "/g/b-narty", query: "safe=1", scroll: 420 },
  { name: "grupa-krotka-nazwa", hash: "/g/b-narty", query: "groupname=Dom" },
  { name: "grupa-dluga-nazwa", hash: "/g/b-narty", query: "groupname=Wyjazd integracyjny nad morze" },
  { name: "grupa-najdluzsza-nazwa", hash: "/g/b-narty", query: "groupname=Wyjazd integracyjny Mazury sierpień 2027" },
  { name: "grupa-najdluzsza-nazwa-320", hash: "/g/b-narty", query: "groupname=Wyjazd integracyjny Mazury sierpień 2027", width: 320, height: 568 },
  { name: "grupa-jedno-slowo-320", hash: "/g/b-narty", query: "groupname=Konstantynopolitańczykowianeczka", width: 320, height: 568 },
  { name: "grupa-czeka", hash: "/g/b-mieszkanie" },
  { name: "grupa-pusta", hash: "/g/b-majowka" },
  { name: "grupa-obca", hash: "/g/b-kawalerski" },
  { name: "dodaj-wydatek", hash: "/g/b-narty", query: "safe=1", steps: [{ click: ".tab-add" }, ...keypad("84,5"), { fill: [".title-input", "Kawa i szarlotka"] }, { receipt: true, pause: 500 }] },
  { name: "dodaj-wydatek-pusty", hash: "/g/b-narty", touch: true, steps: [{ tap: ".tab-add" }] },
  { name: "dodaj-wydatek-podzial", hash: "/g/b-narty", query: "safe=1", touch: true, steps: [{ tap: ".tab-add" }, ...keypad("120"), { tapEach: ".split [data-pick]" }, { tap: '.split [data-pick="m-mietek"]' }] },
  { name: "dodaj-wydatek-podzial-320", hash: "/g/b-narty", width: 320, height: 568, touch: true, steps: [{ tap: ".tab-add" }, ...keypad("120"), { tapEach: ".split [data-pick]" }, { tap: '.split [data-pick="m-ela"]' }] },
  { name: "dodaj-wydatek-kwotami", hash: "/g/b-narty", steps: [{ click: ".tab-add" }, ...keypad("120"), { click: ".split .seg button:nth-child(2)" }, { click: '[data-amount="m-ela"]' }, ...keypad("50"), { click: '[data-amount="m-jarema"]' }] },
  { name: "wydatek-szczegoly", hash: "/g/b-narty", steps: [{ click: ".entry:has-text('Pizza')" }] },
  { name: "wydatek-moj", hash: "/g/b-narty", steps: [{ click: ".entry:has-text('Kawa')" }] },
  { name: "rozlicz", hash: "/g/b-narty", steps: [{ click: ".settle-up" }] },
  { name: "rozlicz-kwota", hash: "/g/b-narty", steps: [{ click: ".debt" }] },
  { name: "rozlicz-inna-kwota", hash: "/g/b-narty", query: "safe=1", steps: [{ click: ".debt" }, { click: ".settle-parts .chip:nth-child(3)" }] },
  { name: "historia", hash: "/g/b-narty/historia" },
  { name: "czlonkowie", hash: "/g/b-narty/ekipa" },
  { name: "ekipa-bez-grup", hash: "/ekipa", query: "mode=empty" },
  { name: "ekipa-tylko-dziennik", hash: "/ekipa", query: "mode=noprofile" },
  { name: "ekipa-admin", hash: "/ekipa", query: "admin=1" },
  { name: "ty", hash: "/ty" },
  { name: "ty-admin", hash: "/ty/admin", query: "admin=1" },
  { name: "ty-admin-reset", hash: "/ty/admin", query: "admin=1", steps: [{ click: "li:nth-child(2) .list-row .btn.small" }] },
  { name: "statystyki", hash: "/ty/statystyki" },
  { name: "treningi", hash: "/ty/treningi" },
  { name: "gry", hash: "/g/b-narty/gry" },
  { name: "gry-ranking", hash: "/g/b-narty/gry", scroll: 520 },
  { name: "gry-pierwszy-raz", hash: "/g/b-narty/gry", query: "last=none" },
  { name: "gry-stary-adres", hash: "/gry" },
  { name: "gry-admin", hash: "/g/b-narty/gry", query: "admin=1", scroll: 520 },
  { name: "zetony-arkusz", hash: "/g/b-narty/gry", query: "admin=1", steps: [{ click: '[data-member="m-ela"]' }, { click: ".chips-tiles .chip-tile:nth-child(2)" }] },
  { name: "zetony-pusty", hash: "/g/b-narty/gry", query: "admin=1", steps: [{ click: '[data-member="m-jarema"]' }] },
  { name: "zetony-odejmij-za-duzo", hash: "/g/b-narty/gry", query: "admin=1", steps: [{ click: '[data-member="m-mietek"]' }, { click: ".chips-mode button:nth-child(2)" }, ...keypad("5"), ...keypad("00")] },
  { name: "zetony-cofnij", hash: "/g/b-narty/gry", query: "admin=1", scroll: 520, steps: [{ click: '[data-member="m-ela"]' }, { click: ".chips-tiles .chip-tile:nth-child(2)" }, { click: ".chips-sheet .btn.primary", pause: 700 }] },
  { name: "zetony-wszyscy", hash: "/g/b-narty/gry", query: "admin=1", steps: [{ click: ".give-all" }, { click: ".chips-tiles .chip-tile:nth-child(3)" }] },
  { name: "zetony-wszyscy-postep", hash: "/g/b-narty/gry", query: "admin=1", steps: [{ click: ".give-all" }, { click: ".chips-tiles .chip-tile:nth-child(2)" }, { click: ".give-sheet .btn.primary", pause: 500 }] },
  { name: "zetony-wszyscy-blad", hash: "/g/b-narty/gry", query: "admin=1&grantfail=m-jarema", steps: [{ click: ".give-all" }, { click: ".chips-tiles .chip-tile:nth-child(2)" }, { click: ".give-sheet .btn.primary", pause: 1600 }] },
  { name: "gra-kolo", hash: "/g/b-narty/gry/losowanie" },
  { name: "gra-ruletka", hash: "/g/b-narty/gry/kasyno" },
  { name: "gra-ruletka-stol", hash: "/g/b-narty/gry/kasyno", reveal: ".bet-modes" },
  { name: "gra-ruletka-zetony", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".bet-modes" },
  { name: "gra-ruletka-split", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".rt", steps: [{ click: ".bet-mode:nth-child(2)" }, { click: '[data-zone="5-8"]' }] },
  { name: "gra-ruletka-zero", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".bet-modes", steps: [{ click: ".bet-mode:nth-child(6)" }, { click: '[data-zone="0-1-2"]' }] },
  { name: "gra-ruletka-dol", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".rt-outside", steps: [{ click: '.rt-out[aria-label^="Czarne"]' }] },
  { name: "gra-ruletka-numery", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".casino-panel" },
  { name: "gra-ruletka-numery-360", hash: "/g/b-narty/gry/kasyno", query: "casino=busy", reveal: ".casino-panel", width: 360, height: 740 },
  { name: "gra-rakieta", hash: "/g/b-narty/gry/rakieta" },
  { name: "gra-rakieta-stawka", hash: "/g/b-narty/gry/rakieta", query: "table=busy", steps: [{ click: ".bet-spot" }, { click: ".chip-picker .token:nth-child(3)" }, { click: ".bet-spot" }, { click: ".bet-spot", pause: 600 }] },
  { name: "gra-rakieta-stawka-360", hash: "/g/b-narty/gry/rakieta", query: "table=busy", width: 360, height: 740, steps: [{ click: ".chip-picker .token:nth-child(4)" }, { click: ".bet-spot" }, { click: ".bet-spot", pause: 600 }] },
  { name: "gra-blackjack", hash: "/g/b-narty/gry/blackjack" },
  { name: "gra-blackjack-stawka", hash: "/g/b-narty/gry/blackjack", query: "table=busy", steps: [{ click: ".bet-spot" }, { click: ".chip-picker .token:nth-child(3)" }, { click: ".bet-spot", pause: 600 }] },
  { name: "gra-wyscig", hash: "/g/b-narty/gry/wyscig" },
  { name: "gra-wyscig-stawka", hash: "/g/b-narty/gry/wyscig", query: "table=busy", reveal: ".casino-betting", steps: [{ click: ".runner-cards li:nth-child(1) button" }, { click: ".chip-picker .token:nth-child(3)" }, { click: ".runner-cards li:nth-child(3) button" }, { click: ".casino-betting .seg button:nth-child(2)" }, { click: ".runner-cards li:nth-child(2) button", pause: 600 }] },
  { name: "ladowanie", hash: "/g/b-narty", query: "mode=loading" },
  { name: "ladowanie-dzien", hash: "/dzien", query: "mode=loading" },
  { name: "ladowanie-ekipa", hash: "/ekipa", query: "mode=loading" },
  { name: "offline", hash: "/ekipa", query: "mode=offline" },
  { name: "desktop-dzien", hash: "/dzien", width: 1280, height: 800 },
  { name: "desktop-dzien-notatka", hash: "/dzien/notatki/n2", width: 1280, height: 800 },
  { name: "desktop-dzien-plan", hash: "/dzien/plan", width: 1280, height: 800 },
  { name: "desktop-grupa", hash: "/g/b-narty", width: 1280, height: 800 },
  { name: "desktop-ekipa", hash: "/ekipa", width: 1280, height: 800 },
  { name: "desktop-gry", hash: "/g/b-narty/gry", query: "admin=1", width: 1280, height: 800 },
];

async function tapEach(page: Page, selector: string): Promise<string[]> {
  const problems: string[] = [];
  const targets = page.locator(selector);
  const count = await targets.count();
  if (count === 0) problems.push(`tapEach ${selector}: nothing to tap`);
  for (let index = 0; index < count; index += 1) {
    const target = targets.nth(index);
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    if (!box) {
      problems.push(`tapEach ${selector} #${index}: not visible`);
      continue;
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const covered = await target.evaluate((element, [px, py]) => {
      const hit = document.elementFromPoint(px!, py!);
      return hit && (hit === element || element.contains(hit)) ? null : hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : "nothing";
    }, [x, y]);
    if (covered) problems.push(`tapEach ${selector} #${index}: covered by ${covered}`);
    for (const round of [0, 1]) {
      const before = await target.getAttribute("aria-checked");
      await page.touchscreen.tap(x, y);
      await page.waitForTimeout(80);
      const after = await target.getAttribute("aria-checked");
      if (before === after) problems.push(`tapEach ${selector} #${index}: tap ${round + 1} left aria-checked=${after}`);
    }
  }
  return problems;
}

await mkdir(out, { recursive: true });
const browser = await engine.launch();
const audits = new Map<string, string>();
const jobs = SCREENS.filter(screen => !only || only.split(",").some(prefix => screen.name.startsWith(prefix))).flatMap(screen => (["light", "dark"] as const).map(theme => ({ screen, theme })));
const order = jobs.map(({ screen, theme }) => `${screen.name}-${theme}`);
const worker = async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { screen, theme } = job;
    const context = await browser.newContext({ viewport: { width: screen.width ?? 390, height: screen.height ?? 844 }, deviceScaleFactor: 2, colorScheme: theme, hasTouch: screen.touch ?? false });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => message.type() === "error" && errors.push(message.text()));
    const params = new URLSearchParams(screen.query ?? "");
    params.set("theme", theme);
    if (!params.has("clock")) params.set("clock", "07:42");
    if (screen.still !== false) params.set("still", "1");
    await page.goto(`${base}?${params}${screen.hash ? `#${screen.hash}` : ""}`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(screen.wait ?? 500);
    for (const step of screen.steps ?? []) {
      if (step.click) await page.click(step.click, { timeout: 3000 }).catch((error: Error) => errors.push(`click ${step.click}: ${error.message.split("\n")[0]}`));
      if (step.tap) await page.tap(step.tap, { timeout: 3000 }).catch((error: Error) => errors.push(`tap ${step.tap}: ${error.message.split("\n")[0]}`));
      if (step.tapEach) errors.push(...(await tapEach(page, step.tapEach)));
      if (step.receipt) await page.setInputFiles(".receipt-compact + input", { name: "paragon.png", mimeType: "image/png", buffer: PIXEL }).catch((error: Error) => errors.push(`receipt: ${error.message.split("\n")[0]}`));
      if (step.fill) await page.fill(step.fill[0], step.fill[1]).catch((error: Error) => errors.push(`fill: ${error.message.split("\n")[0]}`));
      await page.waitForTimeout(step.pause ?? 160);
    }
    if (screen.scroll) await page.evaluate(y => window.scrollTo(0, y), screen.scroll);
    if (screen.reveal) await page.evaluate(selector => window.scrollTo(0, (document.querySelector(selector)?.getBoundingClientRect().top ?? 0) + window.scrollY - 64), screen.reveal);
    await page.waitForTimeout(screen.steps ? 350 : 120);
    await page.screenshot({ path: join(out, `${screen.name}-${theme}.png`) });
    if (theme === "light" && !screen.wait) {
      await page.waitForTimeout(1300);
      const audit = await page.evaluate(() => document.getElementById("audit")?.textContent ?? "");
      audits.set(`${screen.name}-${theme}`, `## ${screen.name}\n${audit}${errors.length ? `\nERRORS\n  ${errors.join("\n  ")}` : ""}`);
    } else if (errors.length) audits.set(`${screen.name}-${theme}`, `## ${screen.name} (${theme})\nERRORS\n  ${errors.join("\n  ")}`);
    await context.close();
  }
};
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
server.close();
await writeFile(join(out, `audit${only ? `-${only.replaceAll(",", "-")}` : ""}.txt`), `${order.flatMap(key => audits.get(key) ?? []).join("\n\n")}\n`);
console.log(`zrzuty: ${out}`);
