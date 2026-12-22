import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@/day/data";
import { eventsOn, layout, occursOn } from "./eventOccurrences";

const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "e1",
  title: "Trening",
  date: "2026-08-17",
  time: "07:00",
  durationMin: 60,
  createdAt: "2026-08-17T06:00:00.000Z",
  ...overrides,
});

describe("occursOn", () => {
  it("jednorazowe wydarzenie tylko w swoim dniu", () => {
    expect(occursOn(event(), "2026-08-17")).toBe(true);
    expect(occursOn(event(), "2026-08-18")).toBe(false);
  });

  it("codzienne wydarzenie od dnia startu", () => {
    const daily = event({ repeat: "daily" });
    expect(occursOn(daily, "2026-08-16")).toBe(false);
    expect(occursOn(daily, "2026-08-25")).toBe(true);
  });

  it("tygodniowe trzyma dzień tygodnia albo wybrane dni", () => {
    const weekly = event({ repeat: "weekly" });
    expect(occursOn(weekly, "2026-08-24")).toBe(true);
    expect(occursOn(weekly, "2026-08-25")).toBe(false);
    const picked = event({ repeat: "weekly", days: [1, 3] });
    expect(occursOn(picked, "2026-08-18")).toBe(true);
    expect(occursOn(picked, "2026-08-20")).toBe(true);
    expect(occursOn(picked, "2026-08-19")).toBe(false);
  });

  it("miesięczne przycina dzień do długości miesiąca", () => {
    const monthly = event({ date: "2026-01-31", repeat: "monthly" });
    expect(occursOn(monthly, "2026-02-28")).toBe(true);
    expect(occursOn(monthly, "2026-03-31")).toBe(true);
    expect(occursOn(monthly, "2026-03-30")).toBe(false);
  });

  it("respektuje datę końca i pominięte dni", () => {
    const limited = event({ repeat: "daily", until: "2026-08-20", skip: ["2026-08-19"] });
    expect(occursOn(limited, "2026-08-19")).toBe(false);
    expect(occursOn(limited, "2026-08-20")).toBe(true);
    expect(occursOn(limited, "2026-08-21")).toBe(false);
  });
});

describe("layout", () => {
  it("nachodzące wydarzenia dzielą szerokość", () => {
    const placed = layout([
      event({ id: "a", time: "09:00", durationMin: 60 }),
      event({ id: "b", time: "09:30", durationMin: 60 }),
    ]);
    expect(placed.every(item => item.columns === 2)).toBe(true);
    expect(new Set(placed.map(item => item.column)).size).toBe(2);
  });

  it("rozłączne wydarzenia zajmują pełną szerokość", () => {
    const placed = layout([
      event({ id: "a", time: "09:00", durationMin: 60 }),
      event({ id: "b", time: "11:00", durationMin: 30 }),
    ]);
    expect(placed.every(item => item.columns === 1)).toBe(true);
  });

  it("eventsOn sortuje po godzinie", () => {
    const list = eventsOn(
      [event({ id: "b", time: "12:00", repeat: "daily" }), event({ id: "a", time: "08:00", repeat: "daily" })],
      "2026-08-20"
    );
    expect(list.map(item => item.id)).toEqual(["a", "b"]);
  });
});

describe("seria założona dziś, oglądana za pół roku", () => {
  const weekly = event({ time: "18:30", repeat: "weekly", days: [0, 2, 4] });

  it("wypada w tych samych dniach tygodnia po zmianie czasu", () => {
    expect(occursOn(weekly, "2026-08-17")).toBe(true);
    expect(occursOn(weekly, "2027-02-15")).toBe(true);
    expect(occursOn(weekly, "2027-02-16")).toBe(false);
    expect(occursOn(weekly, "2027-02-17")).toBe(true);
  });

  it("trzyma tę samą godzinę z zegara, a nie ten sam moment w UTC", () => {
    const winter = eventsOn([weekly], "2027-02-15");
    expect(winter).toHaveLength(1);
    expect(winter[0]?.time).toBe("18:30");
    expect(eventsOn([weekly], "2026-08-17")[0]?.time).toBe("18:30");
  });

  it("seria miesięczna z 31 dnia dociąga się do końca krótszego miesiąca", () => {
    const monthly = event({ date: "2026-08-31", repeat: "monthly" });
    expect(occursOn(monthly, "2026-09-30")).toBe(true);
    expect(occursOn(monthly, "2027-02-28")).toBe(true);
    expect(occursOn(monthly, "2027-02-27")).toBe(false);
    expect(occursOn(monthly, "2027-03-31")).toBe(true);
  });

  it("wypada także w sam dzień zmiany czasu", () => {
    const daily = event({ repeat: "daily" });
    expect(occursOn(daily, "2027-03-28")).toBe(true);
    expect(occursOn(daily, "2026-10-25")).toBe(true);
  });
});
