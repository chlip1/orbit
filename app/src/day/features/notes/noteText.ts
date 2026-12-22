import type { NoteEntry } from "@/day/data";
import { addDays, monthLabel } from "@/day/lib/day";

const MARKDOWN = /\*\*|__|`|^#{1,6}\s|^\s*[-*+]\s|^\s*\d+\.\s|^>\s|\]\(/m;

export const hasMarkdown = (text: string) => MARKDOWN.test(text);

const plain = (line: string) =>
  line
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .trim();

export function notePreview(text: string): { title: string; snippet: string } {
  const [title = "", ...rest] = text.split("\n").map(plain).filter(Boolean);
  return { title: title || "Notatka bez treści", snippet: rest.join(" ") };
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function groupLabel(day: string, today: string): string {
  if (day > today) return "Na później";
  if (day === today) return "Dziś";
  if (day === addDays(today, -1)) return "Wczoraj";
  if (day > addDays(today, -7)) return "Ostatnie 7 dni";
  return capital(monthLabel(day.slice(0, 7)));
}

export function groupNotes(notes: NoteEntry[], today: string): { label: string; notes: NoteEntry[] }[] {
  const groups = new Map<string, NoteEntry[]>();
  const newestFirst = [...notes].sort((left, right) => right.day.localeCompare(left.day) || right.createdAt.localeCompare(left.createdAt));
  for (const note of newestFirst) {
    const label = groupLabel(note.day, today);
    groups.set(label, [...(groups.get(label) ?? []), note]);
  }
  return [...groups].map(([label, entries]) => ({ label, notes: entries }));
}
