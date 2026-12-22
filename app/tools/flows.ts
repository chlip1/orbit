import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { chromium, webkit, type Page } from "playwright";

const site = resolve(fileURLToPath(new URL("../dist-harness", import.meta.url)));
const [only] = process.argv.slice(2);
const engine = process.env.ENGINE === "webkit" ? webkit : chromium;
const WORKERS = 4;
const TYPES: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };

const server = createServer(async (request, response) => {
  try {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    const body = await readFile(join(site, path));
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end();
  }
});
await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/app.html`;

function expect(condition: boolean, what: string): void {
  if (!condition) throw new Error(what);
}

const open = async (page: Page, hash: string, query = "") => {
  await page.goto(`${base}?still=1&clock=10:20${query}#${hash}`);
  await page.locator(".page").first().waitFor();
};
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const check = (page: Page, name: RegExp) => page.getByRole("checkbox", { name });
const ticked = (page: Page, name: RegExp, on: boolean) => page.locator(`[role=checkbox][aria-checked=${on}]`).and(check(page, name)).waitFor();
const gone = (page: Page, text: string | RegExp) => page.locator(".item-title", { hasText: text }).waitFor({ state: "detached" });
const seen = (page: Page, text: string | RegExp) => page.locator(".item-title", { hasText: text }).first().waitFor();
const note = (page: Page) => page.getByRole("textbox", { name: "Treść notatki" });
const add = async (page: Page, kind: RegExp) => {
  await page.locator(".tab-add").tap();
  await page.getByRole("dialog", { name: "Co dodać?" }).getByRole("button", { name: kind }).tap();
};

const FLOWS: Record<string, (page: Page) => Promise<void>> = {
  "task: add with an explicit type, never guessed from the words": async page => {
    await open(page, "/dzien");
    await add(page, /^Zadanie/);
    await page.waitForFunction(() => document.activeElement?.tagName === "TEXTAREA");
    await page.keyboard.type("jutro 9 kupić mleko");
    await page.keyboard.press("Enter");
    await seen(page, "jutro 9 kupić mleko");
    expect((await page.locator("[aria-labelledby=sec-todos] .item-title", { hasText: "jutro 9 kupić mleko" }).count()) === 1, "the task is not in Zadania on today");
  },
  "task: tick with one tap and undo": async page => {
    await open(page, "/dzien");
    await check(page, /Kupić prezent/).tap();
    await ticked(page, /Kupić prezent/, true);
    await button(page, "Cofnij").tap();
    await ticked(page, /Kupić prezent/, false);
  },
  "task: undoing a recurring one leaves no duplicate": async page => {
    await open(page, "/dzien/zadania");
    await check(page, /Przejrzeć raport/).tap();
    await page.waitForFunction(() => [...document.querySelectorAll(".item-title")].filter(item => item.textContent === "Przejrzeć raport tygodniowy").length === 1 && document.querySelector("#sec-upcoming")?.parentElement?.textContent?.includes("2"));
    await button(page, "Cofnij").tap();
    await page.waitForFunction(() => document.querySelector("#sec-upcoming")?.parentElement?.textContent?.includes("1"));
    await ticked(page, /Przejrzeć raport/, false);
  },
  "task: tap opens editing, change the words and the date": async page => {
    await open(page, "/dzien");
    await button(page, "Edytuj zadanie: Kupić prezent").tap();
    await page.getByRole("textbox", { name: "Co trzeba zrobić?" }).fill("Kupić prezent dla Eli");
    await button(page, "Jutro").tap();
    await button(page, "Zapisz").tap();
    await gone(page, "Kupić prezent");
    await page.keyboard.press("ArrowRight");
    await seen(page, "Kupić prezent dla Eli");
  },
  "task: pick any date": async page => {
    await open(page, "/dzien");
    await button(page, "Edytuj zadanie: Kupić prezent").tap();
    await page.getByLabel("Wybierz dzień", { exact: true }).and(page.locator("input")).fill("2031-05-06");
    await button(page, "Zapisz").tap();
    await gone(page, "Kupić prezent");
    await page.goto(`${page.url().split("#")[0]}#/dzien/zadania`);
    await page.locator(".item", { hasText: "Kupić prezent" }).getByText("wt 6 maj").waitFor();
  },
  "task: delete from editing and undo": async page => {
    await open(page, "/dzien");
    await button(page, "Edytuj zadanie: Kupić prezent").tap();
    await button(page, "Usuń").tap();
    await gone(page, "Kupić prezent");
    await button(page, "Cofnij").tap();
    await seen(page, "Kupić prezent");
  },
  "task: a deleted one stays deleted after leaving the app": async page => {
    await open(page, "/dzien");
    await button(page, "Edytuj zadanie: Kupić prezent").tap();
    await button(page, "Usuń").tap();
    await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
    await button(page, "Cofnij").tap();
    await page.getByText("Za późno, to już usunięte").waitFor();
    await gone(page, "Kupić prezent");
  },
  "habit: add, tick, untick, rename, delete": async page => {
    await open(page, "/dzien");
    await add(page, /^Nawyk/);
    await page.keyboard.type("Spacer");
    await button(page, "Dni robocze").tap();
    await button(page, "Codziennie").tap();
    await button(page, "Dodaj nawyk").tap();
    await seen(page, "Spacer");
    await check(page, /^Spacer/).tap();
    await ticked(page, /^Spacer/, true);
    await check(page, /^Spacer/).tap();
    await ticked(page, /^Spacer/, false);
    await button(page, "Edytuj nawyk: Spacer").tap();
    await page.getByRole("textbox", { name: "Jaki nawyk?" }).fill("Długi spacer");
    await button(page, "Zapisz").tap();
    await seen(page, "Długi spacer");
    await button(page, "Edytuj nawyk: Długi spacer").tap();
    await button(page, "Usuń").tap();
    await gone(page, "Długi spacer");
  },
  "habit: quick ticks do not overwrite each other": async page => {
    await open(page, "/dzien");
    for (const name of [/^10 minut/, /^30 minut/, /^Bez telefonu/]) if (await check(page, name).count()) await check(page, name).tap();
    await page.goto(`${page.url().split("#")[0]}#/dzien/nawyki`);
    await page.goto(`${page.url().split("#")[0]}#/dzien`);
    await ticked(page, /^10 minut/, true);
    await ticked(page, /^30 minut/, true);
  },
  "habit: deleting one with history asks first, ending keeps it": async page => {
    await open(page, "/dzien/nawyki");
    await button(page, "Edytuj nawyk: 30 minut czytania").tap();
    await button(page, "Usuń").tap();
    await page.getByRole("dialog", { name: "Usunąć nawyk?" }).waitFor();
    await button(page, "Zostaw").tap();
    await button(page, /^Zakończ nawyk/).tap();
    await button(page, "Otwórz zakończony nawyk: 30 minut czytania").waitFor();
    await button(page, "Cofnij").tap();
    await button(page, "Edytuj nawyk: 30 minut czytania").waitFor();
  },
  "note: full screen, saves itself, back closes it": async page => {
    await open(page, "/dzien");
    await add(page, /^Notatka/);
    await note(page).fill("Pomysły na weekend\nmuzeum");
    await page.getByText("Zapisane").waitFor();
    expect(/#\/dzien\/notatki\/new-1$/.test(page.url()), `the saved note has no address: ${page.url()}`);
    await page.goBack();
    await seen(page, "Pomysły na weekend");
    await page.locator(".note-open", { hasText: "Pomysły" }).tap();
    expect((await note(page).inputValue()) === "Pomysły na weekend\nmuzeum", "the note opened without its text");
    await note(page).fill("Pomysły na święta");
    await button(page, "Wróć").tap();
    await seen(page, "Pomysły na święta");
  },
  "note: delete and undo, an emptied note disappears": async page => {
    await open(page, "/dzien/notatki");
    await page.locator(".note-open").first().tap();
    await button(page, "Usuń").tap();
    await gone(page, /Rano spokojnie/);
    await button(page, "Cofnij").tap();
    await seen(page, /Rano spokojnie/);
    await page.locator(".note-open").first().tap();
    await note(page).fill("");
    await button(page, "Wróć").tap();
    await gone(page, /Rano spokojnie/);
    await page.getByText("Pusta notatka usunięta").waitFor();
  },
  "note: an empty new one is not created": async page => {
    await open(page, "/dzien/notatki");
    const before = await page.locator(".note-open").count();
    await page.locator(".tab-add").tap();
    await note(page).waitFor();
    await button(page, "Wróć").tap();
    await page.locator(".note-open").first().waitFor();
    expect((await page.locator(".note-open").count()) === before, "an empty note was created");
  },
  "note: a failed save says so and keeps the words": async page => {
    await open(page, "/dzien/notatki", "&savefail=1");
    await page.locator(".tab-add").tap();
    await note(page).fill("Nie zgub mnie");
    await page.getByText("Nie zapisane").waitFor();
    await button(page, "Wróć").first().tap();
    await page.getByText("Notatka się nie zapisała").waitFor();
    await page.locator(".toast-action button").tap();
    expect((await note(page).inputValue()) === "Nie zgub mnie", "the unsaved words were lost");
  },
  "day: one tap to another day and back": async page => {
    await open(page, "/dzien");
    await page.locator(".strip-week", { has: page.locator(".today") }).locator(".strip-day:not(.today)").first().tap();
    await button(page, "Wróć do dzisiejszego dnia").tap();
    await page.getByRole("heading", { name: "Dziś" }).waitFor();
    await page.locator(".date-pick").tap();
    await page.locator(".month-cell").nth(10).tap();
    await page.locator(".strip-day.on").waitFor();
    const inside = await page.locator(".strip-day.on").evaluate(element => {
      const box = element.getBoundingClientRect();
      return box.left >= 0 && box.right <= window.innerWidth;
    });
    expect(inside, "the chosen day is not visible on the strip");
  },
  "form: typed words survive a tap outside": async page => {
    await open(page, "/dzien");
    await add(page, /^Zadanie/);
    await page.keyboard.type("Ważne");
    await page.touchscreen.tap(195, 40);
    expect((await page.getByRole("textbox", { name: "Co trzeba zrobić?" }).inputValue()) === "Ważne", "the form closed and lost the words");
  },
};

const browser = await engine.launch();
const queue = Object.entries(FLOWS).filter(([name]) => !only || name.startsWith(only));
let failed = 0;
const worker = async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [name, flow] = next;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    context.setDefaultTimeout(6000);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    try {
      await flow(page);
      expect(errors.length === 0, errors.join("; "));
      console.log(`ok    ${name}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL  ${name}\n      ${(error as Error).message.split("\n").slice(0, 4).join("\n      ")}`);
    }
    await context.close();
  }
};
await Promise.all(Array.from({ length: WORKERS }, worker));
await browser.close();
server.close();
process.exit(failed > 0 ? 1 : 0);
