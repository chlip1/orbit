import { resolve, basename, join } from "node:path";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const [output, columns, ...images] = process.argv.slice(2);
const cols = Number(columns);
const width = Math.min(cols, images.length) * 400 + 10;
const html = `<body style="margin:0;padding:5px;background:#888;display:grid;grid-template-columns:repeat(${cols},390px);gap:10px;font:12px monospace">
${images.map(file => `<figure style="margin:0"><img src="${pathToFileURL(resolve(file))}" style="width:390px;display:block"><figcaption>${basename(file)}</figcaption></figure>`).join("")}</body>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
const file = join(tmpdir(), `sheet-${process.pid}.html`);
await writeFile(file, html);
await page.goto(pathToFileURL(file).href);
await page.waitForLoadState("networkidle");
await page.screenshot({ path: output, fullPage: true });
await browser.close();
