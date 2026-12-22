import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const svg = await readFile(join(root, "public/icon.svg"), "utf8");
const maskable = svg.replace('rx="115"', 'rx="0"').replace("translate(66 66) scale(5.94)", "translate(102 102) scale(4.81)");

const browser = await chromium.launch();
const page = await browser.newPage();
const ICONS: [number, string, string][] = [
  [64, svg, "icon-64.png"],
  [180, svg.replace('rx="115"', 'rx="0"'), "icon-180.png"],
  [512, svg, "icon-512.png"],
  [512, maskable, "icon-maskable-512.png"],
];
for (const [size, source, file] of ICONS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${source}`);
  await page.screenshot({ path: join(root, "public", file), omitBackground: true });
}
await browser.close();
console.log("ikony zapisane w public/");
