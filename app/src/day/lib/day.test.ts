import { describe, expect, it } from "vitest";
import { addDays, addMonths, ageLabel, daysBetween, isoDay, localTime, weekDays, weekStart, weekdayIndex } from "@/day/lib/day";

describe("arytmetyka dni", () => {
  it("dodaje i odejmuje dni przez granicę miesiąca", () => {
    expect(addDays("2026-08-31", 1)).toBe("2026-09-01");
    expect(addDays("2026-09-01", -1)).toBe("2026-08-31");
  });

  it("dodaje miesiące przycinając do końca miesiąca", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-08-23", 1)).toBe("2026-09-23");
  });

  it("liczy różnicę dni", () => {
    expect(daysBetween("2026-08-20", "2026-08-23")).toBe(3);
    expect(daysBetween("2026-08-23", "2026-08-20")).toBe(-3);
  });

  it("numeruje dni tygodnia od poniedziałku", () => {
    expect(weekdayIndex("2026-08-17")).toBe(0);
    expect(weekdayIndex("2026-08-23")).toBe(6);
  });

  it("tydzień zaczyna się w poniedziałek", () => {
    expect(weekStart("2026-08-23")).toBe("2026-08-17");
    expect(weekStart("2026-08-17")).toBe("2026-08-17");
    expect(weekDays("2026-08-19")).toHaveLength(7);
    expect(weekDays("2026-08-19")[0]).toBe("2026-08-17");
  });
});

describe("etykiety", () => {
  it("opisuje wiek zadania", () => {
    expect(ageLabel("2026-08-23T09:00:00.000Z", "2026-08-23")).toBe("dziś");
    expect(ageLabel("2026-08-22T09:00:00.000Z", "2026-08-23")).toBe("wczoraj");
    expect(ageLabel("2026-08-20T09:00:00.000Z", "2026-08-23")).toBe("3 dni");
    expect(ageLabel("2026-08-09T09:00:00.000Z", "2026-08-23")).toBe("2 tyg.");
  });

  it("liczy dzień w strefie Europe/Warsaw, nie w UTC", () => {
    expect(isoDay(new Date("2026-08-22T23:30:00.000Z"))).toBe("2026-08-23");
  });
});

describe("zmiana czasu w Polsce", () => {
  it("dodaje dzień przez wiosenne przejście na czas letni", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  });

  it("dodaje dzień przez jesienne przejście na czas zimowy", () => {
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
    expect(addDays("2026-10-25", 1)).toBe("2026-10-26");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
  });

  it("liczy tygodnie i dni tygodnia niezależnie od przesunięcia zegara", () => {
    expect(weekStart("2026-03-29")).toBe("2026-03-23");
    expect(weekStart("2026-10-25")).toBe("2026-10-19");
    expect(weekdayIndex("2026-03-29")).toBe(6);
    expect(weekdayIndex("2026-10-25")).toBe(6);
  });

  it("liczy odstęp w dniach przez oba przejścia", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
    expect(daysBetween("2026-10-01", "2026-11-01")).toBe(31);
  });

  it("nie gubi ani nie dubluje dnia przy przechodzeniu przez cały marzec", () => {
    const days = new Set<string>();
    let cursor = "2026-03-01";
    for (let index = 0; index < 31; index += 1) {
      days.add(cursor);
      cursor = addDays(cursor, 1);
    }
    expect(days.size).toBe(31);
    expect(cursor).toBe("2026-04-01");
  });
});

describe("historia z innej pory roku", () => {
  it("czyta godzinę przesunięciem obowiązującym wtedy, nie dzisiejszym", () => {
    expect(localTime("2026-02-15T08:05:00.000Z")).toBe("09:05");
    expect(localTime("2026-08-15T07:05:00.000Z")).toBe("09:05");
  });

  it("przypisuje wpis do właściwego dnia po obu stronach roku", () => {
    expect(isoDay(new Date("2026-02-14T23:30:00.000Z"))).toBe("2026-02-15");
    expect(isoDay(new Date("2026-08-14T22:30:00.000Z"))).toBe("2026-08-15");
    expect(isoDay(new Date("2026-02-15T22:30:00.000Z"))).toBe("2026-02-15");
    expect(isoDay(new Date("2026-08-15T21:30:00.000Z"))).toBe("2026-08-15");
  });

  it("nie przesuwa dni w oknie historii sprzed pół roku", () => {
    const start = "2026-02-16";
    const window = Array.from({ length: 28 }, (_, index) => addDays(start, index));
    expect(new Set(window).size).toBe(28);
    expect(window[27]).toBe("2026-03-15");
    expect(daysBetween(start, window[27]!)).toBe(27);
  });
});
