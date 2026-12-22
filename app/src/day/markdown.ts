import { Marked, type Tokens } from "marked";

const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel"]);

export const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function safeUrl(raw: string, images = false): string | null {
  const url = [...raw].filter(char => char.charCodeAt(0) > 0x20 && (char.charCodeAt(0) < 0x7f || char.charCodeAt(0) > 0x9f)).join("");
  const scheme = url.startsWith("#") ? undefined : url.match(/^([^/:]*):/)?.[1]?.toLowerCase();
  if (scheme === undefined) return url.length > 0 && !images ? url : null;
  if (images) return scheme === "https" ? url : null;
  return SAFE_SCHEMES.has(scheme) ? url : null;
}

const parser = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }: Tokens.Link) {
      const label = this.parser.parseInline(tokens);
      const url = safeUrl(href);
      if (!url) return label;
      const titled = title ? ` title="${escapeHtml(title)}"` : "";
      return `<a href="${escapeHtml(url)}"${titled} target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
    image({ href, title, text }: Tokens.Image) {
      const url = safeUrl(href, true);
      if (!url) return escapeHtml(text);
      const titled = title ? ` title="${escapeHtml(title)}"` : "";
      return `<img src="${escapeHtml(url)}" alt="${escapeHtml(text)}"${titled} loading="lazy" referrerpolicy="no-referrer">`;
    },
  },
});

export const renderMarkdown = (text: string) => parser.parse(text, { async: false });
