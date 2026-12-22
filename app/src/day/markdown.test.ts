import { describe, expect, it } from "vitest";
import { renderMarkdown, safeUrl } from "./markdown";

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "em", "del", "code", "pre", "blockquote", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6",
  "hr", "a", "img", "table", "thead", "tbody", "tr", "th", "td", "input",
]);
const ALLOWED_ATTRIBUTES = new Set(["href", "title", "target", "rel", "src", "alt", "loading", "referrerpolicy", "align", "type", "checked", "disabled", "start", "class"]);

function assertSafe(html: string) {
  for (const [, name = "", attributes = ""] of html.matchAll(/<\/?([a-zA-Z][\w-]*)([^>]*)>/g)) {
    expect(ALLOWED_TAGS, `tag <${name}> in ${html}`).toContain(name.toLowerCase());
    for (const [, attribute = "", value = ""] of attributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      expect(ALLOWED_ATTRIBUTES, `attribute ${attribute} in ${html}`).toContain(attribute.toLowerCase());
      if (attribute === "href" || attribute === "src") expect(value).toMatch(/^(https?:|mailto:|tel:|[#/.]|[^:]*$)/i);
    }
  }
}

const PAYLOADS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  "tekst <img src=x onerror=alert(1)> w środku",
  "<svg onload=alert(1)>",
  "<iframe src=javascript:alert(1)></iframe>",
  '<a href="javascript:alert(1)">klik</a>',
  "<details open ontoggle=alert(1)>",
  "<style>body{display:none}</style>",
  "[klik](javascript:alert(1))",
  "[klik](JAVASCRIPT:alert(1))",
  "[klik]( javascript:alert(1))",
  "[klik](java\tscript:alert(1))",
  "[klik](jav&#x61;script:alert(1))",
  "[klik](vbscript:msgbox(1))",
  "[klik](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)",
  "<javascript:alert(1)>",
  "![x](javascript:alert(1))",
  "![x](http://example.com/a.png)",
  '[x](https://example.com "a\\" onmouseover=\\"alert(1)")',
  "[ref]\n\n[ref]: javascript:alert(1)",
  "`<img src=x onerror=alert(1)>`",
  "```\n<script>alert(1)</script>\n```",
];

describe("renderMarkdown", () => {
  it.each(PAYLOADS)("keeps %j inert", payload => {
    const html = renderMarkdown(payload);
    assertSafe(html);
    expect(html).not.toMatch(/<script|<img[^>]*onerror|<svg|<iframe|<style|<details|href="\s*(javascript|vbscript|data):/i);
  });

  it("still renders ordinary markdown", () => {
    const html = renderMarkdown("**ważne**, _kursywa_\n\n- [ ] zadanie\n- punkt\n\n[strona](https://example.com)");
    expect(html).toContain("<strong>ważne</strong>");
    expect(html).toContain("<em>kursywa</em>");
    expect(html).toContain("<li>");
    expect(html).toContain('<a href="https://example.com" target="_blank" rel="noopener noreferrer">strona</a>');
    assertSafe(html);
  });

  it("shows raw HTML as text instead of dropping it", () => {
    expect(renderMarkdown("a <b>b</b>")).toContain("&lt;b&gt;b&lt;/b&gt;");
  });

  it("keeps the link text when the address is refused", () => {
    expect(renderMarkdown("[klik](javascript:alert(1))")).toContain("klik");
  });
});

describe("safeUrl", () => {
  it("allows web, mail, phone and relative links only", () => {
    expect(safeUrl("https://example.com")).toBe("https://example.com");
    expect(safeUrl("mailto:a@example.com")).toBe("mailto:a@example.com");
    expect(safeUrl("tel:+48123")).toBe("tel:+48123");
    expect(safeUrl("#dzis")).toBe("#dzis");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl(" \u0001javascript:alert(1)")).toBeNull();
    expect(safeUrl("data:text/html,x")).toBeNull();
    expect(safeUrl("jav&#x61;script:alert(1)")).toBeNull();
  });

  it("allows only https images", () => {
    expect(safeUrl("https://example.com/a.png", true)).toBe("https://example.com/a.png");
    expect(safeUrl("http://example.com/a.png", true)).toBeNull();
    expect(safeUrl("/media/a.jpg", true)).toBeNull();
  });
});
