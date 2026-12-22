import type { Cadence, Habit, HabitLog, HabitVersion } from "@/day/data";
import { addDays, weekdayIndex } from "@/day/lib/day";

export const WEEKDAY_LETTERS = ["pn", "wt", "śr", "cz", "pt", "so", "nd"] as const;

export const startDay = (habit: Habit) => habit.createdAt.slice(0, 10);

export const historyEnd = (date: string, today: string) => (date > today ? today : date);

export function versionFor(habit: Habit, date: string): HabitVersion | undefined {
  let match: HabitVersion | undefined;
  for (const version of habit.versions) if (version.from <= date && (!match || version.from >= match.from)) match = version;
  return match ?? habit.versions[0];
}

export function inRange(habit: Habit, date: string) {
  if (date < startDay(habit)) return false;
  return !(habit.archivedFrom && date >= habit.archivedFrom);
}

export function isDue(habit: Habit, date: string) {
  if (!inRange(habit, date)) return false;
  return daysOfVersion(versionFor(habit, date)).includes(weekdayIndex(date));
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WORK_DAYS = [0, 1, 2, 3, 4];
export const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every(day => b.includes(day));

export const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: "Codziennie", days: ALL_DAYS },
  { label: "Dni robocze", days: WORK_DAYS },
];

export function daysOfVersion(version: HabitVersion | undefined) {
  if (!version) return [];
  if (version.cadence === "daily") return ALL_DAYS;
  if (version.cadence === "weekdays") return WORK_DAYS;
  return version.days ?? [];
}

export const daysOf = (habit: Habit, date: string) => daysOfVersion(versionFor(habit, date));

export function cadenceFromDays(days: number[]): { cadence: Cadence; days?: number[] } {
  const sorted = [...new Set(days)].sort();
  if (sameDays(sorted, ALL_DAYS)) return { cadence: "daily" };
  if (sameDays(sorted, WORK_DAYS)) return { cadence: "weekdays" };
  return { cadence: "custom", days: sorted };
}

export function daysLabel(days: number[]) {
  if (days.length === 0) return "brak dni";
  if (sameDays(days, ALL_DAYS)) return "codziennie";
  if (sameDays(days, WORK_DAYS)) return "pn–pt";
  return [...days].sort().map(day => WEEKDAY_LETTERS[day]).join(" ");
}

export const cadenceLabel = (habit: Habit, date: string) => daysLabel(daysOf(habit, date));

export const isDone = (log: HabitLog, date: string, habitId: string) => (log[date] ?? []).includes(habitId);

export function streakOf(habit: Habit, log: HabitLog, upTo: string) {
  let streak = 0;
  let cursor = upTo;
  const floor = startDay(habit);
  while (cursor >= floor) {
    if (isDue(habit, cursor)) {
      if (!isDone(log, cursor, habit.id)) break;
      streak++;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function dayProgress(habits: Habit[], log: HabitLog, date: string) {
  const due = habits.filter(habit => isDue(habit, date));
  return {
    due: due.length,
    done: due.filter(habit => isDone(log, date, habit.id)).length,
    habits: due,
  };
}

export interface HistoryCell {
  date: string;
  applicable: boolean;
  due: boolean;
  done: boolean;
}

export function historyCells(habit: Habit, log: HabitLog, upTo: string, count: number): HistoryCell[] {
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(upTo, i - count + 1);
    const applicable = inRange(habit, date);
    return { date, applicable, due: applicable && isDue(habit, date), done: isDone(log, date, habit.id) };
  });
}

export function consistency(habit: Habit, log: HabitLog, upTo: string, window: number) {
  const cells = historyCells(habit, log, upTo, window).filter(cell => cell.due);
  if (cells.length === 0) return null;
  return Math.round((cells.filter(cell => cell.done).length / cells.length) * 100);
}

export function perfectStreak(habits: Habit[], log: HabitLog, upTo: string) {
  if (habits.length === 0) return 0;
  const floor = habits.reduce((earliest, habit) => (startDay(habit) < earliest ? startDay(habit) : earliest), upTo);
  let streak = 0;
  let cursor = upTo;
  while (cursor >= floor) {
    const progress = dayProgress(habits, log, cursor);
    if (progress.due > 0) {
      if (progress.done < progress.due) break;
      streak++;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function rangeRate(habits: Habit[], log: HabitLog, from: string, to: string) {
  let due = 0;
  let done = 0;
  for (let cursor = from; cursor <= to; cursor = addDays(cursor, 1)) {
    const progress = dayProgress(habits, log, cursor);
    due += progress.due;
    done += progress.done;
  }
  return { due, done, rate: due > 0 ? Math.round((done / due) * 100) : null };
}

export function hasHistory(log: HabitLog, habitId: string) {
  return Object.values(log).some(ids => ids.includes(habitId));
}
