import { describe, expect, it } from "vitest";
import type { CalendarEvent, NoteEntry, Todo } from "@/day/data";
import { carriedCount, closedOn, daySummary, habitsWord, headline, hourWindow, notesOn, plannedOn, statTiles, tasksOfDay, tasksWord } from "./dayPlan";

const todo = (overrides: Partial<Todo> = {}): Todo => ({
  id: "t1",
  text: "Zadanie",
  done: false,
  createdAt: "2026-08-20T08:00:00.000Z",
  ...overrides,
});

const event = (time: string, durationMin: number): CalendarEvent => ({
  id: `e-${time}`,
  title: "Spotkanie",
  date: "2026-08-21",
  time,
  durationMin,
  createdAt: "2026-08-20T08:00:00.000Z",
});

describe("plannedOn", () => {
  const overdue = todo({ id: "old", plannedFor: "2026-08-19" });
  const onDay = todo({ id: "today", plannedFor: "2026-08-21" });
  const later = todo({ id: "later", plannedFor: "2026-08-25" });
  const closed = todo({ id: "closed", plannedFor: "2026-08-21", done: true, doneAt: "2026-08-21T10:00:00.000Z" });

  it("carries overdue tasks into today", () => {
    const result = plannedOn([overdue, onDay, later, closed], "2026-08-21", "2026-08-21");
    expect(result.map(item => item.id)).toEqual(["old", "today"]);
  });

  it("shows only that day when looking at another day", () => {
    const result = plannedOn([overdue, onDay, later], "2026-08-25", "2026-08-21");
    expect(result.map(item => item.id)).toEqual(["later"]);
  });
});

describe("tasksOfDay", () => {
  it("keeps one entry per task and never orders by done", () => {
    const open = todo({ id: "open", plannedFor: "2026-08-21", createdAt: "2026-08-21T09:00:00.000Z" });
    const done = todo({
      id: "done",
      plannedFor: "2026-08-21",
      createdAt: "2026-08-21T08:00:00.000Z",
      done: true,
      doneAt: "2026-08-21T11:00:00.000Z",
    });
    expect(tasksOfDay([open], [done, done]).map(item => item.id)).toEqual(["done", "open"]);
  });
});

describe("closedOn and carriedCount", () => {
  it("matches the closing day in Warsaw time", () => {
    const late = todo({ id: "late", done: true, doneAt: "2026-08-21T22:30:00.000Z" });
    expect(closedOn([late], "2026-08-22").map(item => item.id)).toEqual(["late"]);
  });

  it("counts only tasks planned before the day", () => {
    const planned = [todo({ id: "a", plannedFor: "2026-08-19" }), todo({ id: "b", plannedFor: "2026-08-21" })];
    expect(carriedCount(planned, "2026-08-21")).toBe(1);
  });
});

describe("notesOn", () => {
  it("returns the day's notes newest first", () => {
    const notes: NoteEntry[] = [
      { id: "n1", day: "2026-08-21", createdAt: "2026-08-21T08:00:00.000Z", text: "rano" },
      { id: "n2", day: "2026-08-21", createdAt: "2026-08-21T20:00:00.000Z", text: "wieczorem" },
      { id: "n3", day: "2026-08-20", createdAt: "2026-08-20T20:00:00.000Z", text: "wczoraj" },
    ];
    expect(notesOn(notes, "2026-08-21").map(note => note.id)).toEqual(["n2", "n1"]);
  });
});

describe("hourWindow", () => {
  it("keeps the default window when everything fits", () => {
    expect(hourWindow([event("09:00", 60)], 6, 23)).toEqual([6, 23]);
  });

  it("stretches to cover an event outside the window", () => {
    expect(hourWindow([event("04:30", 60)], 6, 23)).toEqual([4, 23]);
  });

  it("never runs past the last hour of the day", () => {
    expect(hourWindow([event("23:30", 120)], 6, 23)).toEqual([6, 23]);
  });
});

describe("headline", () => {
  const base = { isToday: true, habitsDue: 0, habitsDone: 0, plannedCount: 0, closedCount: 0 };

  it("names what is left", () => {
    expect(headline({ ...base, habitsDue: 3, habitsDone: 1, plannedCount: 2 })).toBe("zostało: 2 nawyki · 2 zadania");
  });

  it("distinguishes an empty day from a finished one", () => {
    expect(headline(base)).toBe("dzień bez planu");
    expect(headline({ ...base, habitsDue: 2, habitsDone: 2 })).toBe("wszystko zamknięte");
  });

  it("says nothing about progress on a past day", () => {
    expect(headline({ ...base, isToday: false, habitsDue: 3 })).toBe("widok historyczny");
  });
});

describe("statTiles", () => {
  it("marks a tile full only when there is something to finish", () => {
    const tiles = statTiles({
      habitsDue: 0,
      habitsDone: 0,
      plannedCount: 0,
      closedCount: 0,
      events: [],
      noteCount: 0,
    });
    expect(tiles[0]?.full).toBe(false);
    expect(tiles[1]?.full).toBe(false);
    expect(tiles[2]?.sub).toBe("pusty kalendarz");
  });

  it("reports the first event's time", () => {
    const tiles = statTiles({
      habitsDue: 2,
      habitsDone: 2,
      plannedCount: 0,
      closedCount: 1,
      events: [event("07:15", 30)],
      noteCount: 2,
    });
    expect(tiles[0]?.full).toBe(true);
    expect(tiles[2]?.sub).toBe("najbliższe 07:15");
    expect(tiles[3]?.sub).toBe("notatki");
  });
});

describe("daySummary", () => {
  const base = { habitsDue: 4, habitsDone: 1, open: 3, closed: 0, events: 2 };

  it("says what is left today with correct Polish plurals", () => {
    expect(daySummary({ when: "today", ...base })).toBe("Przed tobą 3 nawyki i 3 zadania");
    expect(daySummary({ when: "today", ...base, habitsDue: 6, open: 1 })).toBe("Przed tobą 5 nawyków i 1 zadanie");
    expect(daySummary({ when: "today", ...base, habitsDone: 4, open: 0 })).toBe("Na dziś wszystko zrobione");
  });

  it("does not scold an empty day", () => {
    expect(daySummary({ when: "today", habitsDue: 0, habitsDone: 0, open: 0, closed: 0, events: 0 })).toBe("Spokojny dzień, nic nie czeka");
    expect(daySummary({ when: "past", habitsDue: 0, habitsDone: 0, open: 0, closed: 0, events: 0 })).toBe("Ten dzień bez wpisów");
    expect(daySummary({ when: "future", habitsDue: 4, habitsDone: 0, open: 0, closed: 0, events: 0 })).toBe("Nic jeszcze nie zaplanowane");
  });

  it("describes other days by what happened or what is planned", () => {
    expect(daySummary({ when: "past", ...base, closed: 2 })).toBe("Zrobione: 1 z 4 nawyków i 2 zadania");
    expect(daySummary({ when: "future", ...base, events: 1 })).toBe("Zaplanowane: 3 zadania i 1 wydarzenie");
  });

  it("declines numbers the Polish way", () => {
    expect([1, 2, 5, 12, 22, 25, 112].map(habitsWord)).toEqual(["1 nawyk", "2 nawyki", "5 nawyków", "12 nawyków", "22 nawyki", "25 nawyków", "112 nawyków"]);
    expect(tasksWord(14)).toBe("14 zadań");
  });
});
