import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INTRO_MS, INTRO_REDUCED_MS } from "../Intro";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");


function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(match => [match[1]!, match[2]!.trim()]));
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255).map(value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high! + 0.05) / (low! + 0.05);
};

const THEMES = { dark: block(":root[data-theme=\"dark\"]"), light: block(":root[data-theme=\"light\"]") };

describe("tokens", () => {
  it("defines the same names in both themes and in the automatic light theme", () => {
    const auto = block(":root:not([data-theme])");
    expect(Object.keys(THEMES.light).sort()).toEqual(Object.keys(THEMES.dark).sort());
    expect(auto).toEqual(THEMES.light);
  });

  for (const [name, theme] of Object.entries(THEMES)) {
    it(`keeps text readable in the ${name} theme (WCAG AA 4.5:1)`, () => {
      for (const surface of ["bg", "bg-2"]) {
        for (const ink of ["ink", "ink-2", "ink-3", "accent-ink", "pos", "neg", "lilac"]) {
          expect(contrast(theme[ink]!, theme[surface]!), `${ink} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(theme["warn"]!, theme["bg-2"]!), "warn on bg-2").toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["on-accent"]!, theme["accent"]!), "on-accent on accent").toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme["ink-2"]!, theme["bg-3"]!), "ink-2 on bg-3").toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("intro", () => {
  it("lasts at most 1.3 s and a quarter of a second with reduced motion", () => {
    expect(INTRO_MS).toBeLessThanOrEqual(1300);
    expect(INTRO_REDUCED_MS).toBeLessThanOrEqual(250);
  });
});
