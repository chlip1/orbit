import { describe, expect, it } from "vitest";
import type { NoteEntry } from "@/day/data";
import { groupNotes, hasMarkdown, notePreview } from "./noteText";

const note = (id: string, day: string, time = "10:00"): NoteEntry => ({ id, day, text: id, createdAt: `${day}T${time}:00.000Z` });

describe("a note on a list", () => {
  it("takes the first line for the title and the rest for the preview", () => {
    expect(notePreview("Zakupy\n\n- mleko\n- chleb")).toEqual({ title: "Zakupy", snippet: "mleko chleb" });
    expect(notePreview("Jedno zdanie")).toEqual({ title: "Jedno zdanie", snippet: "" });
  });

  it("shows the words, not the markdown signs", () => {
    expect(notePreview("# **Plan** na `dziś`\n1. [lekarz](https://example.com)\n- [ ] telefon")).toEqual({ title: "Plan na dziś", snippet: "lekarz telefon" });
    expect(notePreview("**").title).toBe("Notatka bez treści");
  });

  it("offers the formatted view only when there is something to format", () => {
    expect(hasMarkdown("Zwykłe zdanie - z myślnikiem.")).toBe(false);
    expect(hasMarkdown("- mleko")).toBe(true);
    expect(hasMarkdown("**ważne**")).toBe(true);
  });
});

describe("the list of notes", () => {
  it("groups by how long ago, newest first", () => {
    const groups = groupNotes([note("old", "2026-10-03"), note("today-1", "2026-12-22", "08:00"), note("week", "2026-12-17"), note("today-2", "2026-12-22", "12:00"), note("yesterday", "2026-12-21"), note("ahead", "2026-12-25")], "2026-12-22");
    expect(groups.map(group => [group.label, group.notes.map(item => item.id)])).toEqual([
      ["Na później", ["ahead"]],
      ["Dziś", ["today-2", "today-1"]],
      ["Wczoraj", ["yesterday"]],
      ["Ostatnie 7 dni", ["week"]],
      ["Październik 2026", ["old"]],
    ]);
  });
});
