import { describe, expect, it } from "vitest";
import type { CalendarEvent, Habit, Todo } from "@/day/data";
import { dayAgenda, habitTiles, untilLabel } from "./dayAgenda";

const TODAY = "2026-12-22";

const event = (id: string, time: string, durationMin: number, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title: id,
  date: TODAY,
  time,
  durationMin,
  createdAt: "2026-12-01T08:00:00.000Z",
  ...extra,
});

const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, text: id, done: false, createdAt: "2026-12-20T08:00:00.000Z", plannedFor: TODAY, ...extra });

const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({
  id,
  name: id,
  versions: [{ from: "2026-12-01", cadence: "daily" }],
  createdAt: "2026-12-01T07:00:00.000Z",
  ...extra,
});

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

const events = [event("lunch", "13:00", 45), event("daily", "09:15", 15), event("review", "11:00", 90), event("evening", "20:00", 30)];
const todos = [
  todo("today"),
  todo("carried", { plannedFor: "2026-12-21", createdAt: "2026-12-18T08:00:00.000Z" }),
  todo("closed", { done: true, doneAt: "2026-12-22T09:30:00.000Z" }),
  todo("backlog", { plannedFor: undefined }),
  todo("later", { plannedFor: "2026-12-26" }),
];

describe("one list for the day", () => {
  it("puts events on the time axis and splits past, now and next", () => {
    const agenda = dayAgenda({ events, todos, date: TODAY, today: TODAY, now: minutes("11:30") });
    expect(agenda.timed.map(item => [item.event.id, item.moment])).toEqual([
      ["daily", "past"],
      ["review", "now"],
      ["lunch", "next"],
      ["evening", "later"],
    ]);
    expect(agenda.past).toBe(1);
    expect(agenda.nowAt).toBe(2);
  });

  it("lists tasks without a time under the events, carried ones first and done ones apart", () => {
    const agenda = dayAgenda({ events, todos, date: TODAY, today: TODAY, now: minutes("07:42") });
    expect(agenda.open.map(item => item.id)).toEqual(["carried", "today"]);
    expect(agenda.carried).toBe(1);
    expect(agenda.done.map(item => item.id)).toEqual(["closed"]);
    expect(agenda.open.some(item => item.id === "backlog" || item.id === "later")).toBe(false);
  });

  it("draws the now line before the first event still ahead, or after all of them", () => {
    expect(dayAgenda({ events, todos: [], date: TODAY, today: TODAY, now: minutes("07:00") }).nowAt).toBe(0);
    expect(dayAgenda({ events, todos: [], date: TODAY, today: TODAY, now: minutes("22:00") }).nowAt).toBe(4);
  });

  it("has no now line, no next and no carried tasks on other days", () => {
    const tomorrow = dayAgenda({ events, todos, date: "2026-12-26", today: TODAY, now: minutes("10:00") });
    expect(tomorrow.nowAt).toBe(-1);
    expect(tomorrow.upNext).toBeNull();
    expect(tomorrow.timed).toHaveLength(0);
    expect(tomorrow.open.map(item => item.id)).toEqual(["later"]);
    const yesterday = dayAgenda({ events: [event("old", "10:00", 60, { date: "2026-12-21" })], todos, date: "2026-12-21", today: TODAY, now: 0 });
    expect(yesterday.timed.map(item => item.moment)).toEqual(["past"]);
    expect(yesterday.open.map(item => item.id)).toEqual(["carried"]);
  });

  it("shows a repeating event on every day it happens", () => {
    const weekly = event("gym", "18:30", 75, { date: "2026-12-07", repeat: "weekly", days: [0, 2, 4] });
    expect(dayAgenda({ events: [weekly], todos: [], date: "2026-12-23", today: TODAY, now: 0 }).timed).toHaveLength(1);
    expect(dayAgenda({ events: [weekly], todos: [], date: TODAY, today: TODAY, now: 0 }).timed).toHaveLength(0);
  });

  it("knows an empty day", () => {
    expect(dayAgenda({ events: [], todos: [], date: TODAY, today: TODAY, now: 0 }).empty).toBe(true);
  });
});

describe("now and next", () => {
  it("prefers what is happening now, then what comes next, then the first task", () => {
    const now = dayAgenda({ events, todos, date: TODAY, today: TODAY, now: minutes("11:30") }).upNext;
    expect(now).toMatchObject({ kind: "event", item: { event: { id: "review" }, moment: "now" }, minutes: 60 });
    const next = dayAgenda({ events, todos, date: TODAY, today: TODAY, now: minutes("07:42") }).upNext;
    expect(next).toMatchObject({ kind: "event", item: { event: { id: "daily" } }, minutes: 93 });
    const task = dayAgenda({ events, todos, date: TODAY, today: TODAY, now: minutes("21:00") }).upNext;
    expect(task).toMatchObject({ kind: "task", todo: { id: "carried" } });
    expect(dayAgenda({ events: [], todos: [], date: TODAY, today: TODAY, now: 0 }).upNext).toBeNull();
  });

  it("says how long until it starts", () => {
    expect(untilLabel(0)).toBe("teraz");
    expect(untilLabel(25)).toBe("za 25 min");
    expect(untilLabel(60)).toBe("za 1 h");
    expect(untilLabel(93)).toBe("za 1 h 33 min");
  });
});

describe("habit tiles", () => {
  const log = { "2026-12-19": ["read"], "2026-12-20": ["read"], "2026-12-21": ["read", "run"], "2026-12-22": ["run"] };
  const habits = [habit("read"), habit("run"), habit("old", { archivedFrom: "2026-12-10" }), habit("weekend", { versions: [{ from: "2026-12-01", cadence: "custom", days: [5, 6] }] })];

  it("shows only what is due that day", () => {
    expect(habitTiles(habits, log, TODAY, TODAY).map(tile => tile.habit.id)).toEqual(["read", "run"]);
    expect(habitTiles(habits, log, "2026-12-26", TODAY).map(tile => tile.habit.id)).toEqual(["read", "run", "weekend"]);
  });

  it("keeps a streak alive until the day is over", () => {
    const [read, run] = habitTiles(habits, log, TODAY, TODAY);
    expect(read).toMatchObject({ done: false, streak: 3 });
    expect(run).toMatchObject({ done: true, streak: 2 });
  });

  it("does not let future days be ticked", () => {
    expect(habitTiles(habits, log, "2026-12-23", TODAY).every(tile => tile.locked)).toBe(true);
    expect(habitTiles(habits, log, "2026-12-21", TODAY).some(tile => tile.locked)).toBe(false);
  });
});
