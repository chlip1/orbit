import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const index = pathToFileURL(join(root, "prototype/index.html")).href;
const views = [
  ["compare-phone-orbita-dark", "d=orbita&t=dark&s=dzien&v=phone", 900],
  ["compare-phone-papier-light", "d=papier&t=light&s=ekipa&v=phone", 900],
  ["compare-side-dzien-light", "d=orbita&t=light&s=dzien&v=side", 1000],
  ["compare-side-ekipa-dark", "d=orbita&t=dark&s=ekipa&v=side", 1000],
  ["compare-all-paczka-light", "d=paczka&t=light&s=dzien&v=all", 1300],
  ["compare-desktop-orbita-dark", "d=orbita&t=dark&s=dzien&v=desktop", 900],
];
const browser = await chromium.launch();
for (const [name, hash, height] of views) {
  const page = await browser.newPage({ viewport: { width: 1440, height }, deviceScaleFactor: 1 });
  await page.goto(`${index}#${hash}`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(root, "shots", `${name}.png`) });
  await page.close();
}
await browser.close();
