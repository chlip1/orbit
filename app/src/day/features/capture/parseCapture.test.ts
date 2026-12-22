import { describe, expect, it } from "vitest";
import { captureAction, describeCapture, parseCapture, type CaptureContext } from "./parseCapture";

const TODAY = "2026-12-22";
const at = (text: string, extra: Partial<CaptureContext> = {}) => parseCapture(text, { today: TODAY, date: TODAY, now: "07:42", ...extra });

describe("what kind of thing was typed", () => {
  it("a plain sentence is a task for the day on screen", () => {
    const capture = at("kupić mleko");
    expect(capture).toMatchObject({ kind: "todo", title: "Kupić mleko", date: TODAY, inferred: true, ready: true });
    expect(captureAction(capture)).toEqual({ kind: "todo", input: { text: "Kupić mleko", plannedFor: TODAY } });
  });

  it("a time makes it an event", () => {
    const capture = at("jutro 9 spotkanie z Elą");
    expect(capture).toMatchObject({ kind: "event", title: "Spotkanie z Elą", date: "2026-12-23", time: "09:00", durationMin: 60 });
    expect(captureAction(capture)).toEqual({ kind: "event", input: { title: "Spotkanie z Elą", date: "2026-12-23", time: "09:00", durationMin: 60 } });
  });

  it("prefixes name the kind outright", () => {
    expect(at("nawyk: czytanie")).toMatchObject({ kind: "habit", title: "Czytanie", inferred: false });
    expect(at("Notatka: jutro zadzwonię o 9")).toMatchObject({ kind: "note", title: "jutro zadzwonię o 9", date: TODAY });
    expect(at("cel: domknąć wdrożenie")).toMatchObject({ kind: "goal", title: "Domknąć wdrożenie" });
    expect(at("cel tygodnia: dwa treningi")).toMatchObject({ kind: "goal", title: "Dwa treningi" });
    expect(at("zadanie: jutro 9 przelew")).toMatchObject({ kind: "todo", title: "9 przelew", date: "2026-12-23" });
    expect(at("wydarzenie: kino")).toMatchObject({ kind: "event", title: "Kino", time: "08:00" });
  });

  it("a daily rhythm without a time is a habit, with a time an event", () => {
    expect(at("codziennie medytacja")).toMatchObject({ kind: "habit", title: "Medytacja", repeat: "daily", days: null });
    expect(at("w dni robocze bez telefonu przy śniadaniu")).toMatchObject({ kind: "habit", days: [0, 1, 2, 3, 4] });
    expect(at("w poniedziałki i czwartki siłownia")).toMatchObject({ kind: "habit", title: "Siłownia", days: [0, 3] });
    expect(at("codziennie 7 joga")).toMatchObject({ kind: "event", title: "Joga", time: "07:00", repeat: "daily" });
  });

  it("a weekly or monthly rhythm without a time stays a repeating task", () => {
    expect(at("co tydzień raport")).toMatchObject({ kind: "todo", title: "Raport", repeat: "weekly", date: TODAY });
    expect(at("co miesiąc czynsz")).toMatchObject({ kind: "todo", title: "Czynsz", repeat: "monthly" });
  });

  it("more than one line is a note", () => {
    expect(at("Dobry dzień.\nJutro więcej snu")).toMatchObject({ kind: "note", title: "Dobry dzień.\nJutro więcej snu" });
  });

  it("the screen can suggest the kind when nothing in the text does", () => {
    expect(at("czytanie", { fallback: "habit" })).toMatchObject({ kind: "habit", inferred: true });
    expect(at("spotkanie z Elą", { fallback: "event" })).toMatchObject({ kind: "event", time: "08:00" });
    expect(at("jutro 9 spotkanie", { fallback: "habit" })).toMatchObject({ kind: "event" });
  });
});

describe("Polish relative dates", () => {
  const dateOf = (text: string) => at(text).date;

  it("reads today, tomorrow and the days around", () => {
    expect(dateOf("dziś pranie")).toBe(TODAY);
    expect(dateOf("dzisiaj pranie")).toBe(TODAY);
    expect(dateOf("na jutro pranie")).toBe("2026-12-23");
    expect(dateOf("pojutrze pranie")).toBe("2026-12-24");
    expect(dateOf("wczoraj pranie")).toBe("2026-12-21");
  });

  it("reads weekdays as the next such day, today included", () => {
    expect(dateOf("w piątek pranie")).toBe("2026-12-25");
    expect(dateOf("we wtorek pranie")).toBe(TODAY);
    expect(dateOf("w środę pranie")).toBe("2026-12-23");
    expect(dateOf("poniedziałek pranie")).toBe("2026-12-28");
    expect(dateOf("w niedzielę pranie")).toBe("2026-12-27");
    expect(dateOf("w przyszły wtorek pranie")).toBe("2026-12-29");
    expect(dateOf("w przyszłą środę pranie")).toBe("2026-12-30");
  });

  it("reads counted spans and weeks", () => {
    expect(dateOf("za 3 dni pranie")).toBe("2026-12-25");
    expect(dateOf("za tydzień pranie")).toBe("2026-12-29");
    expect(dateOf("za dwa tygodnie pranie")).toBe("2027-01-05");
    expect(dateOf("za miesiąc pranie")).toBe("2027-01-22");
    expect(dateOf("w przyszłym tygodniu pranie")).toBe("2026-12-28");
    expect(dateOf("w weekend pranie")).toBe("2026-12-26");
  });

  it("reads written dates and rolls a past day into next year", () => {
    expect(dateOf("24.12 wigilia")).toBe("2026-12-24");
    expect(dateOf("5.01 urodziny")).toBe("2027-01-05");
    expect(dateOf("3 stycznia urodziny")).toBe("2027-01-03");
    expect(dateOf("31 gru sylwester")).toBe("2026-12-31");
    expect(dateOf("12.03.2026 rozliczenie")).toBe("2026-03-12");
    expect(dateOf("2027-02-14 walentynki")).toBe("2027-02-14");
    expect(dateOf("31.02 nic")).toBe(TODAY);
  });

  it("works without Polish letters", () => {
    expect(dateOf("w piatek pranie")).toBe("2026-12-25");
    expect(dateOf("w sobote pranie")).toBe("2026-12-26");
    expect(dateOf("dzis pranie")).toBe(TODAY);
    expect(at("w przyszly wtorek o 9 dentysta")).toMatchObject({ date: "2026-12-29", time: "09:00", title: "Dentysta" });
  });

  it("puts a task without a day in the backlog when asked", () => {
    const capture = at("kiedyś wymienić opony");
    expect(capture).toMatchObject({ kind: "todo", title: "Wymienić opony", date: null, someday: true });
    expect(captureAction(capture)).toEqual({ kind: "todo", input: { text: "Wymienić opony" } });
  });
});

describe("times and lengths", () => {
  it("reads spoken, written and ranged times", () => {
    expect(at("o 9 dentysta")).toMatchObject({ time: "09:00", durationMin: 60, title: "Dentysta" });
    expect(at("dentysta 9:30")).toMatchObject({ time: "09:30", title: "Dentysta" });
    expect(at("dentysta 14.45")).toMatchObject({ time: "14:45", date: TODAY });
    expect(at("jutro 9-10:30 warsztaty")).toMatchObject({ time: "09:00", durationMin: 90, title: "Warsztaty" });
    expect(at("od 18 do 20 urodziny Tosi")).toMatchObject({ time: "18:00", durationMin: 120, title: "Urodziny Tosi" });
    expect(at("w piątek o 19 kino przez 2 h")).toMatchObject({ date: "2026-12-25", time: "19:00", durationMin: 120, title: "Kino" });
    expect(at("jutro o 8 bieganie pół godziny")).toMatchObject({ time: "08:00", durationMin: 30, title: "Bieganie" });
  });

  it("does not take counts for hours", () => {
    expect(at("kupić 2 mleka")).toMatchObject({ kind: "todo", title: "Kupić 2 mleka", time: null });
    expect(at("jutro 2 mleka")).toMatchObject({ kind: "todo", title: "2 mleka", date: "2026-12-23" });
    expect(at("jutro 10 km biegu")).toMatchObject({ kind: "todo", title: "10 km biegu" });
    expect(at("przeczytać 30 stron")).toMatchObject({ kind: "todo", title: "Przeczytać 30 stron" });
    expect(at("bieganie 30 min")).toMatchObject({ kind: "todo", title: "Bieganie 30 min" });
    expect(at("o 25 nic")).toMatchObject({ kind: "todo" });
  });

  it("an event without a time today starts at the next full hour", () => {
    expect(at("kino", { kind: "event", now: "17:20" })).toMatchObject({ time: "18:00" });
    expect(at("jutro kino", { kind: "event" })).toMatchObject({ time: "09:00", date: "2026-12-23" });
  });

  it("weekly events start on their first day", () => {
    const capture = at("co czwartek 18:30 basen");
    expect(capture).toMatchObject({ kind: "event", repeat: "weekly", days: [3], date: "2026-12-24", time: "18:30", title: "Basen" });
    expect(captureAction(capture)).toEqual({ kind: "event", input: { title: "Basen", date: "2026-12-24", time: "18:30", durationMin: 60, repeat: "weekly", days: [3] } });
  });
});

describe("correcting what was recognised", () => {
  it("one tap changes the kind and gives unused words back to the title", () => {
    const capture = at("jutro 9 spotkanie z Elą", { kind: "todo" });
    expect(capture).toMatchObject({ kind: "todo", title: "9 spotkanie z Elą", date: "2026-12-23", time: null, inferred: false });
    expect(at("jutro 9 spotkanie z Elą", { kind: "habit" })).toMatchObject({ title: "Jutro 9 spotkanie z Elą" });
    expect(at("jutro 9 spotkanie z Elą", { kind: "note" })).toMatchObject({ title: "jutro 9 spotkanie z Elą", date: TODAY });
  });

  it("a recognised date or time can be read literally", () => {
    expect(at("spotkanie 24.12", { literal: ["date"] })).toMatchObject({ kind: "todo", title: "Spotkanie 24.12", date: TODAY });
    expect(at("jutro 9 spotkanie", { literal: ["time"] })).toMatchObject({ kind: "todo", title: "9 spotkanie" });
    expect(at("codziennie kawa", { literal: ["repeat"] })).toMatchObject({ kind: "todo", title: "Codziennie kawa", repeat: null });
  });

  it("remembers what was said for the preview chips", () => {
    expect(at("jutro o 9 spotkanie co tydzień").said).toEqual({ date: "jutro", time: "o 9", repeat: "co tydzień" });
  });

  it("empty or date-only input is not ready", () => {
    expect(at("").ready).toBe(false);
    expect(at("jutro 9").ready).toBe(false);
    expect(captureAction(at("   "))).toBeNull();
  });
});

describe("the preview line", () => {
  const texts = (capture: Parameters<typeof describeCapture>[0]) => describeCapture(capture, TODAY).map(part => part.text);

  it("says when and how often", () => {
    expect(texts(at("jutro 9 spotkanie z Elą"))).toEqual(["jutro, śr 23.12", "09:00–10:00"]);
    expect(texts(at("kupić mleko"))).toEqual(["dziś"]);
    expect(texts(at("kiedyś opony"))).toEqual(["bez dnia"]);
    expect(texts(at("nawyk: czytanie"))).toEqual(["codziennie"]);
    expect(texts(at("w poniedziałki i czwartki siłownia"))).toEqual(["pn cz"]);
    expect(texts(at("cel: dwa treningi"))).toEqual(["ten tydzień"]);
    expect(texts(at("cel: w przyszłym tygodniu urlop"))).toEqual(["tydzień od 28.12"]);
    expect(texts(at("co czwartek 18:30 basen"))).toEqual(["pojutrze, cz 24.12", "18:30–19:30", "co tydzień: cz"]);
  });

  it("marks which parts were recognised in the text", () => {
    expect(describeCapture(at("jutro 9 spotkanie"), TODAY)).toEqual([
      { text: "jutro, śr 23.12", source: "date" },
      { text: "09:00–10:00", source: "time" },
    ]);
    expect(describeCapture(at("kupić mleko"), TODAY)).toEqual([{ text: "dziś" }]);
  });

  it("habits keep their rhythm when saved", () => {
    expect(captureAction(at("nawyk: czytanie"))).toEqual({ kind: "habit", input: { name: "Czytanie", cadence: "daily" } });
    expect(captureAction(at("w dni robocze joga"))).toEqual({ kind: "habit", input: { name: "Joga", cadence: "weekdays" } });
    expect(captureAction(at("w soboty i niedziele długi spacer"))).toEqual({ kind: "habit", input: { name: "Długi spacer", cadence: "custom", days: [5, 6] } });
  });

  it("goals land in the week of their date", () => {
    expect(captureAction(at("cel: w przyszłym tygodniu urlop"))).toEqual({ kind: "goal", week: "2026-12-28", text: "Urlop" });
    expect(captureAction(at("cel: domknąć wdrożenie"))).toEqual({ kind: "goal", week: "2026-12-21", text: "Domknąć wdrożenie" });
  });

  it("notes keep the day on screen", () => {
    expect(captureAction(at("notatka: dobry dzień", { date: "2026-12-20" }))).toEqual({ kind: "note", text: "dobry dzień", day: "2026-12-20" });
  });
});
