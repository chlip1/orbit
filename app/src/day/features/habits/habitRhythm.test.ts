import { describe, expect, it } from "vitest";
import type { Habit, HabitLog } from "@/day/data";
import { consistency, dayProgress, historyCells, historyEnd, isDue, perfectStreak, streakOf } from "./habitRhythm";

const habit = (overrides: Partial<Habit> = {}): Habit => ({
  id: "h1",
  name: "Czytanie",
  versions: [{ from: "2026-08-10", cadence: "daily" }],
  createdAt: "2026-08-10T08:00:00.000Z",
  ...overrides,
});

describe("isDue", () => {
  it("nie obowiązuje przed utworzeniem", () => {
    expect(isDue(habit(), "2026-08-09")).toBe(false);
    expect(isDue(habit(), "2026-08-10")).toBe(true);
  });

  it("nie obowiązuje od dnia zakończenia", () => {
    const ended = habit({ archivedFrom: "2026-08-20" });
    expect(isDue(ended, "2026-08-19")).toBe(true);
    expect(isDue(ended, "2026-08-20")).toBe(false);
  });

  it("czyta rytm z wersji obowiązującej danego dnia", () => {
    const versioned = habit({
      versions: [
        { from: "2026-08-10", cadence: "weekdays" },
        { from: "2026-08-17", cadence: "daily" },
      ],
    });
    expect(isDue(versioned, "2026-08-14")).toBe(true);
    expect(isDue(versioned, "2026-08-15")).toBe(false);
    expect(isDue(versioned, "2026-08-23")).toBe(true);
  });

  it("obsługuje wybrane dni tygodnia", () => {
    const custom = habit({ versions: [{ from: "2026-08-10", cadence: "custom", days: [0, 2] }] });
    expect(isDue(custom, "2026-08-17")).toBe(true);
    expect(isDue(custom, "2026-08-18")).toBe(false);
    expect(isDue(custom, "2026-08-19")).toBe(true);
  });
});

describe("historia", () => {
  const log: HabitLog = { "2026-08-20": ["h1"], "2026-08-21": ["h1"] };

  it("dni przed utworzeniem nie są pominięciami", () => {
    const cells = historyCells(habit(), log, "2026-08-21", 20);
    const early = cells.find(cell => cell.date === "2026-08-05");
    expect(early?.applicable).toBe(false);
    expect(early?.due).toBe(false);
  });

  it("skuteczność liczy tylko dni obowiązywania", () => {
    const fresh = habit({ createdAt: "2026-08-20T08:00:00.000Z", versions: [{ from: "2026-08-20", cadence: "daily" }] });
    expect(consistency(fresh, log, "2026-08-21", 30)).toBe(100);
  });

  it("zmiana rytmu nie przepisuje przeszłości", () => {
    const before = consistency(habit({ versions: [{ from: "2026-08-10", cadence: "weekdays" }] }), log, "2026-08-21", 30);
    const after = consistency(
      habit({
        versions: [
          { from: "2026-08-10", cadence: "weekdays" },
          { from: "2026-08-22", cadence: "daily" },
        ],
      }),
      log,
      "2026-08-21",
      30
    );
    expect(after).toBe(before);
  });
});

describe("serie", () => {
  it("liczy serię do przerwania", () => {
    const log: HabitLog = { "2026-08-19": ["h1"], "2026-08-20": ["h1"], "2026-08-21": ["h1"] };
    expect(streakOf(habit(), log, "2026-08-21")).toBe(3);
    expect(streakOf(habit(), log, "2026-08-22")).toBe(0);
  });

  it("dni wolne nie łamią serii", () => {
    const weekdayHabit = habit({ versions: [{ from: "2026-08-10", cadence: "weekdays" }] });
    const log: HabitLog = { "2026-08-20": ["h1"], "2026-08-21": ["h1"] };
    expect(streakOf(weekdayHabit, log, "2026-08-23")).toBe(2);
  });

  it("dzień w pełni odhaczony przedłuża serię pełnych dni", () => {
    const second = habit({ id: "h2", name: "Trening" });
    const log: HabitLog = { "2026-08-20": ["h1", "h2"], "2026-08-21": ["h1", "h2"] };
    expect(perfectStreak([habit(), second], log, "2026-08-21")).toBe(2);
  });
});

describe("dayProgress", () => {
  it("pomija nawyki poza okresem obowiązywania", () => {
    const active = habit();
    const ended = habit({ id: "h2", archivedFrom: "2026-08-15" });
    const progress = dayProgress([active, ended], { "2026-08-20": ["h1"] }, "2026-08-20");
    expect(progress.due).toBe(1);
    expect(progress.done).toBe(1);
  });
});

describe("historyEnd", () => {
  const today = "2026-08-21";

  it("przycina wybrany dzień z przyszłości do dziś", () => {
    expect(historyEnd("2026-08-29", today)).toBe(today);
    expect(historyEnd(today, today)).toBe(today);
    expect(historyEnd("2026-08-15", today)).toBe("2026-08-15");
  });

  it("dzięki temu historia nie sięga w przyszłość", () => {
    const cells = historyCells(habit(), {}, historyEnd("2026-08-29", today), 28);
    expect(cells.every(cell => cell.date <= today)).toBe(true);
  });

  it("i przyszłe dni nie liczą się jako pominięte", () => {
    const log: HabitLog = { "2026-08-21": ["h1"] };
    const clamped = consistency(habit(), log, historyEnd("2026-08-29", today), 30);
    expect(clamped).toBe(consistency(habit(), log, today, 30));
    expect(consistency(habit(), log, "2026-08-29", 30)).toBeLessThan(clamped!);
  });
});
