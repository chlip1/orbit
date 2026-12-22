import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const app = pathToFileURL(join(root, "prototype/app.html")).href;
const out = join(root, "shots");
const [onlyDir, onlyScreen] = process.argv.slice(2);

const directions = ["papier", "orbita", "paczka"];
const themes = ["light", "dark"];
const screens = ["login", "dzien", "ekipa", "dodaj", "gra", "ty", "pusto", "pusto-ekipa", "ladowanie"];

const browser = await chromium.launch();
const shoot = async (d, t, screen, file, { width = 390, height = 844, still = true, wait = 450 } = {}) => {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: t });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`${app}?d=${d}&t=${t}${still ? "&still=1" : ""}#${screen}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: file });
  if (errors.length) console.error(`${d}/${screen}-${t}:`, errors.join("; "));
  await context.close();
};

for (const d of directions) {
  if (onlyDir && onlyDir !== d) continue;
  await mkdir(join(out, d), { recursive: true });
  for (const t of themes) {
    for (const s of screens) {
      if (onlyScreen && onlyScreen !== s) continue;
      await shoot(d, t, s, join(out, d, `${s}-${t}.png`));
    }
    if (!onlyScreen || onlyScreen === "intro") {
      await shoot(d, t, "intro", join(out, d, `intro-a-${t}.png`), { still: false, wait: 380 });
      await shoot(d, t, "intro", join(out, d, `intro-b-${t}.png`), { still: false, wait: 900 });
    }
    if (!onlyScreen || onlyScreen === "desktop") {
      await shoot(d, t, "dzien", join(out, d, `desktop-dzien-${t}.png`), { width: 1280, height: 800 });
    }
  }
}
await browser.close();
console.log(`zapisano do ${out}`);
