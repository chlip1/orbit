import { describe, expect, it } from "vitest";
import type { Todo } from "@/day/data";
import { taskGroups, taskMeta, whenLabel, whenOf, withoutTick } from "./taskGroups";

const TODAY = "2026-12-22";
const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, text: id, done: false, createdAt: "2026-12-01T08:00:00.000Z", ...extra });

describe("when a task is planned", () => {
  it("names the choice the form should show", () => {
    expect(whenOf(TODAY, TODAY)).toBe("today");
    expect(whenOf("2026-12-23", TODAY)).toBe("tomorrow");
    expect(whenOf("2026-12-28", TODAY)).toBe("other");
    expect(whenOf("2026-12-20", TODAY)).toBe("other");
    expect(whenOf(null, TODAY)).toBe("none");
  });

  it("says it in words", () => {
    expect(whenLabel(TODAY, TODAY)).toBe("na dziś");
    expect(whenLabel("2026-12-23", TODAY)).toBe("na jutro");
    expect(whenLabel("2026-12-28", TODAY)).toBe("pn 28 gru");
    expect(whenLabel(undefined, TODAY)).toBe("bez terminu");
  });
});

describe("the small print under a task", () => {
  it("says since when a task waits, and nothing on its own day", () => {
    expect(taskMeta(todo("a", { plannedFor: "2026-12-21" }), TODAY, TODAY)).toEqual([{ text: "z wczoraj", late: true }]);
    expect(taskMeta(todo("a", { plannedFor: "2026-12-18" }), TODAY, TODAY)).toEqual([{ text: "z pt 18 gru", late: true }]);
    expect(taskMeta(todo("a", { plannedFor: TODAY }), TODAY, TODAY)).toEqual([]);
    expect(taskMeta(todo("a", { plannedFor: "2026-12-23", repeat: "weekly" }), TODAY, TODAY)).toEqual([
      { text: "jutro", late: false },
      { text: "co tydzień", late: false },
    ]);
    expect(taskMeta(todo("a", { plannedFor: "2026-12-18", done: true }), TODAY, TODAY)).toEqual([]);
  });
});

describe("all tasks", () => {
  const todos = [
    todo("someday"),
    todo("later", { plannedFor: "2026-12-30" }),
    todo("today", { plannedFor: TODAY }),
    todo("late", { plannedFor: "2026-12-20" }),
    todo("done-1", { done: true, doneAt: "2026-12-20T10:00:00.000Z" }),
    todo("done-2", { done: true, doneAt: "2026-12-21T10:00:00.000Z" }),
  ];

  it("puts every task in exactly one group", () => {
    const groups = taskGroups(todos, TODAY);
    expect(groups.due.map(item => item.id)).toEqual(["late", "today"]);
    expect(groups.upcoming.map(item => item.id)).toEqual(["later"]);
    expect(groups.someday.map(item => item.id)).toEqual(["someday"]);
    expect(groups.done.map(item => item.id)).toEqual(["done-2", "done-1"]);
  });

  it("keeps a task that was just ticked where it was", () => {
    const ticked = todos.map(item => (item.id === "today" ? { ...item, done: true, doneAt: "2026-12-22T10:00:00.000Z" } : item));
    expect(taskGroups(ticked, TODAY).due.map(item => item.id)).toEqual(["late"]);
    expect(taskGroups(withoutTick(ticked, new Set(["today"])), TODAY).due.map(item => item.id)).toEqual(["late", "today"]);
  });
});
