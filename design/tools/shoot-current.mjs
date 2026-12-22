import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = join(root, "design/audit/shots");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json", ".mp3": "audio/mpeg" };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise(done => server.listen(0, done));
const base = `http://localhost:${server.address().port}`;

const ledger = (query, hash = "") => `${base}/ledger/dist-harness/app.html?${query}${hash}`;
const journal = (query, hash) => `${base}/journal/dist-harness/app.html?${query}#${hash}`;
const g = "#/g/all";

const pages = [
  ["01-signin", t => ledger(`mode=signin&theme=${t}`)],
  ["02-intro", t => ledger(`theme=${t}&intro=1`), 1400],
  ["03-ledger-home", t => ledger(`theme=${t}`)],
  ["04-ledger-board", t => ledger(`theme=${t}`, g)],
  ["05-ledger-history", t => ledger(`theme=${t}`, `${g}/historia`)],
  ["06-ledger-games", t => ledger(`theme=${t}`, `${g}/gry`)],
  ["07-ledger-roulette", t => ledger(`theme=${t}`, `${g}/kasyno`)],
  ["08-ledger-people", t => ledger(`theme=${t}`, `${g}/ekipa`)],
  ["09-ledger-profile", t => ledger(`theme=${t}`, `${g}/ekipa/m-ela`)],
  ["10-journal-day", t => journal(`theme=${t}`, "day")],
  ["11-journal-calendar", t => journal(`theme=${t}`, "calendar")],
  ["12-journal-habits", t => journal(`theme=${t}`, "habits")],
  ["13-journal-todo", t => journal(`theme=${t}`, "todo")],
  ["14-journal-notes", t => journal(`theme=${t}`, "notes")],
  ["15-journal-stats", t => journal(`theme=${t}`, "stats")],
];

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const only = process.argv[2];
for (const theme of ["light", "dark"]) {
  for (const [name, url, wait = 1800] of pages) {
    if (only && !name.includes(only)) continue;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.goto(url(theme));
    await page.waitForTimeout(wait);
    await page.screenshot({ path: join(out, `${name}-${theme}.png`) });
    if (!name.includes("intro") && !name.includes("signin")) await page.screenshot({ path: join(out, `${name}-${theme}-full.jpg`), fullPage: true, type: "jpeg", quality: 72, scale: "css" });
    await context.close();
  }
}
await browser.close();
server.close();
console.log(`zapisano do ${out}`);
