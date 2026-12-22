import { ConflictError, NotFoundError } from "@/journal/common";
import { DynamoRepository } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, habitKey, logKey } from "@/journal/common/dynamo";
import type { Habit } from "@/journal/models";
import type { HabitItem, HabitLogItem } from "../types";

const MAX_ATTEMPTS = 5;

export class HabitRepository extends DynamoRepository {
  async list(): Promise<Habit[]> {
    const items = await this.queryPrefix<HabitItem>(SORT_KEY_PREFIX.habit);
    return items
      .map(item => this.strip<Habit>(item))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async get(id: string): Promise<Habit | null> {
    const item = await this.getItem<HabitItem>(habitKey(id));
    return item ? this.strip<Habit>(item) : null;
  }

  async create(habit: Habit): Promise<Habit> {
    const stored = await this.putNew({ ...habit, SK: habitKey(habit.id) });
    if (!stored) throw new ConflictError("Habit already exists.");
    return habit;
  }

  async mutate(id: string, mutator: (habit: Habit) => Habit): Promise<Habit> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const item = await this.getItem<HabitItem>(habitKey(id));
      if (!item) throw new NotFoundError("Habit not found.");
      const next = mutator(this.strip<Habit>(item));
      const stored = await this.putItem({ ...next, SK: habitKey(id) }, item.rev);
      if (stored) return next;
    }
    throw new ConflictError("Habit was modified concurrently, retry the request.");
  }

  async remove(id: string): Promise<boolean> {
    return this.deleteItem(habitKey(id));
  }

  async listLog(): Promise<HabitLogItem[]> {
    const items = await this.queryPrefix<HabitLogItem>(SORT_KEY_PREFIX.log);
    return items.sort((left, right) => left.date.localeCompare(right.date));
  }

  async putLogDay(date: string, habitIds: readonly string[]): Promise<void> {
    if (habitIds.length === 0) {
      await this.deleteItem(logKey(date), { requireExisting: false });
      return;
    }
    await this.putItem({ date, habitIds: [...habitIds], SK: logKey(date) });
  }

  async detachHabit(item: HabitLogItem, habitId: string): Promise<void> {
    const remaining = item.habitIds.filter(id => id !== habitId);
    if (remaining.length === 0) {
      await this.deleteItem(item.SK, { requireExisting: false });
      return;
    }
    await this.putItem({ date: item.date, habitIds: remaining, SK: item.SK }, item.rev);
  }
}
