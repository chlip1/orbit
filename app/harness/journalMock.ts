import type { CalendarEvent, Feature, Goal, Habit, HabitLog, HabitPatch, NoteEntry, Todo, WorkoutSession } from "@/day/data";
import { addDays, addMonths, isoDay } from "@/day/lib/day";

export interface MockJournal {
  features: Feature[];
  workouts: WorkoutSession[];
  todos: Todo[];
  habits: Habit[];
  log: HabitLog;
  notes: NoteEntry[];
  goals: Goal[];
  events: CalendarEvent[];
}

type Entity = { id: string };
type Reply = { status: number; body?: unknown };
type Body = Record<string, unknown>;

const JOURNAL_PATH = /^\/(todos|habits|notes|goals|events|workouts)(\/|$)/;

export const isJournalPath = (path: string) => JOURNAL_PATH.test(path);

const nextPlan = (todo: Todo) => {
  const from = todo.plannedFor ?? isoDay();
  return todo.repeat === "daily" ? addDays(from, 1) : todo.repeat === "weekly" ? addDays(from, 7) : addMonths(from, 1);
};

const patched = <T extends Entity>(item: T, body: Body): T => {
  const next: Body = { ...item, ...body };
  for (const key of Object.keys(next)) if (next[key] === null) delete next[key];
  return next as T;
};

function patchHabit(habit: Habit, { cadence, days, restore, ...rest }: HabitPatch): Habit {
  const from = isoDay();
  const next = { ...habit, ...rest, ...(cadence && { versions: [...habit.versions.filter(version => version.from !== from), { from, cadence, ...(days && { days }) }] }) };
  if (restore) delete next.archivedFrom;
  return next;
}

export function mockJournal(journal: MockJournal) {
  let created = 0;
  const stamp = () => ({ id: `new-${(created += 1)}`, createdAt: new Date().toISOString() });

  const patchTodo = (todo: Todo, body: Body): Todo => {
    const next = patched(todo, body);
    const followUp = `next-${todo.id}`;
    if (body.done === true && !todo.done) {
      next.doneAt = new Date().toISOString();
      if (next.repeat && !journal.todos.some(item => item.id === followUp)) journal.todos.push({ id: followUp, text: next.text, done: false, createdAt: next.doneAt, plannedFor: nextPlan(next), repeat: next.repeat });
    }
    if (body.done === false) {
      delete next.doneAt;
      journal.todos = journal.todos.filter(item => item.id !== followUp);
    }
    return next;
  };

  return (method: string, path: string, body: Body): Reply | null => {
    if (!isJournalPath(path) || method === "GET") return null;
    const [, kind, id, day] = path.split("/");
    if (kind === "habits" && id === "log" && day) {
      journal.log[day] = body.habitIds as string[];
      return { status: 200, body: { date: day, habitIds: journal.log[day] } };
    }
    if (kind === "workouts") return method === "PUT" ? { status: 200, body: { date: id, ...body, updatedAt: new Date().toISOString() } } : { status: 204 };
    const lists = journal as unknown as Record<string, Entity[]>;
    const list = lists[kind!]!;
    if (method === "POST") {
      const { cadence, days, ...rest } = body;
      const extra = kind === "habits" ? { versions: [{ from: isoDay(), cadence, ...(days ? { days } : {}) }] } : { ...(cadence ? { cadence } : {}), ...(days ? { days } : {}) };
      const defaults = kind === "events" ? { durationMin: 60 } : kind === "habits" || kind === "notes" ? {} : { done: false };
      const item = { ...defaults, ...rest, ...extra, ...stamp() };
      list.push(item);
      return { status: 201, body: item };
    }
    const found = list.find(item => item.id === id);
    if (!found) return { status: 404, body: { errorMessage: "Not found." } };
    if (method === "DELETE") {
      lists[kind!] = list.filter(item => item !== found);
      return { status: 204 };
    }
    const next = kind === "habits" ? patchHabit(found as Habit, body as HabitPatch) : kind === "todos" ? patchTodo(found as Todo, body) : patched(found, { ...body, ...(kind === "notes" && { updatedAt: new Date().toISOString() }) });
    lists[kind!] = lists[kind!]!.map(item => (item.id === id ? next : item));
    return { status: 200, body: next };
  };
}
