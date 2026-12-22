import { describe, expect, it } from "vitest";
import { ConflictError } from "@/journal/common";
import type { Habit } from "@/journal/models";
import type { HabitLogItem } from "../types";
import { type HabitRepository } from "../repositories";
import { HabitService } from "./habitService";

class FakeHabitRepository {
  removed: string[] = [];
  detached: { date: string; habitId: string }[] = [];

  constructor(
    private habits: Habit[] = [],
    private log: HabitLogItem[] = [],
  ) {}

  async list(): Promise<Habit[]> {
    return this.habits;
  }

  async get(id: string): Promise<Habit | null> {
    return this.habits.find(habit => habit.id === id) ?? null;
  }

  async create(habit: Habit): Promise<Habit> {
    this.habits = [...this.habits, habit];
    return habit;
  }

  async mutate(id: string, mutator: (habit: Habit) => Habit): Promise<Habit> {
    const current = this.habits.find(habit => habit.id === id);
    if (!current) throw new Error("missing habit");
    const next = mutator(current);
    this.habits = this.habits.map(habit => (habit.id === id ? next : habit));
    return next;
  }

  async remove(id: string): Promise<boolean> {
    this.removed.push(id);
    this.habits = this.habits.filter(habit => habit.id !== id);
    return true;
  }

  async listLog(): Promise<HabitLogItem[]> {
    return this.log;
  }

  async putLogDay(): Promise<void> {}

  async detachHabit(item: HabitLogItem, habitId: string): Promise<void> {
    this.detached.push({ date: item.date, habitId });
  }
}

const logItem = (date: string, habitIds: string[]): HabitLogItem => ({
  PK: "U#u1",
  SK: `LOG#${date}`,
  rev: 0,
  date,
  habitIds,
});

const habit = (overrides: Partial<Habit> = {}): Habit => ({
  id: "h1",
  name: "Reading",
  versions: [{ from: "2026-08-01", cadence: "weekdays" }],
  createdAt: "2026-08-01T08:00:00.000Z",
  ...overrides,
});

const serviceWith = (habits: Habit[], log: HabitLogItem[] = []) => {
  const repository = new FakeHabitRepository(habits, log);
  return { repository, service: new HabitService("u1", repository as unknown as HabitRepository) };
};

describe("changing a habit rhythm", () => {
  it("appends a version instead of rewriting the current one", async () => {
    const { service } = serviceWith([habit()]);

    const patched = await service.patch("h1", { cadence: "daily", from: "2026-08-21" });

    expect(patched.versions).toEqual([
      { from: "2026-08-01", cadence: "weekdays" },
      { from: "2026-08-21", cadence: "daily" },
    ]);
  });

  it("replaces a version added on the same day rather than stacking duplicates", async () => {
    const { service } = serviceWith([
      habit({
        versions: [
          { from: "2026-08-01", cadence: "weekdays" },
          { from: "2026-08-21", cadence: "daily" },
        ],
      }),
    ]);

    const patched = await service.patch("h1", { cadence: "custom", days: [0, 2, 4], from: "2026-08-21" });

    expect(patched.versions).toHaveLength(2);
    expect(patched.versions[1]).toEqual({ from: "2026-08-21", cadence: "custom", days: [0, 2, 4] });
  });

  it("rejects a custom rhythm without days", async () => {
    const { service } = serviceWith([habit()]);

    await expect(service.patch("h1", { cadence: "custom", days: [] })).rejects.toThrow(/custom/);
  });

  it("renames without touching the rhythm", async () => {
    const { service } = serviceWith([habit()]);

    const patched = await service.patch("h1", { name: "Reading in the morning" });

    expect(patched.name).toBe("Reading in the morning");
    expect(patched.versions).toHaveLength(1);
  });
});

describe("ending and deleting a habit", () => {
  it("ends a habit with a date and restores it by clearing that date", async () => {
    const { service } = serviceWith([habit()]);

    const ended = await service.patch("h1", { archivedFrom: "2026-08-21" });
    expect(ended.archivedFrom).toBe("2026-08-21");

    const restored = await service.patch("h1", { restore: true });
    expect(restored.archivedFrom).toBeUndefined();
  });

  it("refuses to delete a habit with history unless forced", async () => {
    const { service } = serviceWith([habit()], [logItem("2026-08-20", ["h1"])]);

    await expect(service.remove("h1", false)).rejects.toBeInstanceOf(ConflictError);
  });

  it("clears the log entries when forced", async () => {
    const { repository, service } = serviceWith(
      [habit()],
      [logItem("2026-08-19", ["h1", "h2"]), logItem("2026-08-20", ["h2"])],
    );

    await service.remove("h1", true);

    expect(repository.removed).toEqual(["h1"]);
    expect(repository.detached).toEqual([{ date: "2026-08-19", habitId: "h1" }]);
  });
});
