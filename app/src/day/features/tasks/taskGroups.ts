import type { Repeat, Todo } from "@/day/data";
import { addDays, dayLabel, relativeDayLabel } from "@/day/lib/day";

export type When = "today" | "tomorrow" | "other" | "none";

export const REPEAT_LABEL: Record<Repeat, string> = { daily: "codziennie", weekly: "co tydzień", monthly: "co miesiąc" };

export function whenOf(plannedFor: string | null, today: string): When {
  if (!plannedFor) return "none";
  if (plannedFor === today) return "today";
  return plannedFor === addDays(today, 1) ? "tomorrow" : "other";
}

export function whenLabel(plannedFor: string | null | undefined, today: string): string {
  if (!plannedFor) return "bez terminu";
  const label = relativeDayLabel(plannedFor, today);
  return label === dayLabel(plannedFor) ? label : label === "dziś" ? "na dziś" : label === "jutro" ? "na jutro" : label;
}

export function taskMeta(todo: Todo, date: string, today: string): { text: string; late: boolean }[] {
  const parts: { text: string; late: boolean }[] = [];
  if (!todo.done && todo.plannedFor && todo.plannedFor !== date) {
    const late = todo.plannedFor < today;
    parts.push({ text: late ? `z ${todo.plannedFor === addDays(today, -1) ? "wczoraj" : dayLabel(todo.plannedFor)}` : relativeDayLabel(todo.plannedFor, today), late });
  }
  if (todo.repeat) parts.push({ text: REPEAT_LABEL[todo.repeat], late: false });
  return parts;
}

const byPlan = (left: Todo, right: Todo) => (left.plannedFor ?? "").localeCompare(right.plannedFor ?? "") || left.createdAt.localeCompare(right.createdAt);

export function taskGroups(todos: Todo[], today: string) {
  const open = todos.filter(todo => !todo.done).sort(byPlan);
  return {
    due: open.filter(todo => todo.plannedFor && todo.plannedFor <= today),
    upcoming: open.filter(todo => todo.plannedFor && todo.plannedFor > today),
    someday: open.filter(todo => !todo.plannedFor),
    done: todos.filter(todo => todo.done).sort((left, right) => (right.doneAt ?? "").localeCompare(left.doneAt ?? "")),
  };
}

export const withoutTick = (todos: Todo[], ids: ReadonlySet<string>): Todo[] => (ids.size === 0 ? todos : todos.map(todo => (ids.has(todo.id) ? { ...todo, done: false } : todo)));
