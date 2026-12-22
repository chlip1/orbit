import type { CalendarEvent, Habit, HabitLog, NoteEntry, Todo } from "@/day/data";
import { eventsOn } from "@/day/features/calendar/eventOccurrences";
import { dayProgress } from "@/day/features/habits/habitRhythm";
import { addDays, isoDay, minutesOf } from "@/day/lib/day";

export const STRIP_DAYS = 14;

export interface DayMark {
  date: string;
  due: number;
  share: number;
  hasEvents: boolean;
  tasks: number;
  tasksDone: boolean;
  notes: boolean;
}

export interface StatTile {
  label: string;
  value: string;
  sub?: string;
  share?: number;
  full?: boolean;
}

const byPlanThenCreation = (left: Todo, right: Todo) =>
  (left.plannedFor ?? "").localeCompare(right.plannedFor ?? "") || left.createdAt.localeCompare(right.createdAt);

export function plannedOn(todos: Todo[], date: string, today: string): Todo[] {
  const carryOver = date === today;
  return todos
    .filter(todo => !todo.done && todo.plannedFor && (carryOver ? todo.plannedFor <= date : todo.plannedFor === date))
    .sort(byPlanThenCreation);
}

export function closedOn(todos: Todo[], date: string): Todo[] {
  return todos
    .filter(todo => todo.done && todo.doneAt && isoDay(new Date(todo.doneAt)) === date)
    .sort((left, right) => (left.doneAt ?? "").localeCompare(right.doneAt ?? ""));
}

export function tasksOfDay(planned: Todo[], closed: Todo[]): Todo[] {
  const unique = new Map<string, Todo>();
  for (const todo of [...planned, ...closed]) unique.set(todo.id, todo);
  return [...unique.values()].sort(byPlanThenCreation);
}

export function notesOn(notes: NoteEntry[], date: string): NoteEntry[] {
  return notes.filter(note => note.day === date).sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function carriedCount(planned: Todo[], date: string): number {
  return planned.filter(todo => todo.plannedFor && todo.plannedFor < date).length;
}

export function stripMarks(
  today: string,
  habits: Habit[],
  log: HabitLog,
  todos: Todo[],
  events: CalendarEvent[],
  notes: NoteEntry[]
): DayMark[] {
  return Array.from({ length: STRIP_DAYS }, (_, index) => {
    const day = addDays(today, index - STRIP_DAYS + 2);
    const progress = dayProgress(habits, log, day);
    const planned = todos.filter(todo => !todo.done && todo.plannedFor === day).length;
    const closed = closedOn(todos, day).length;
    return {
      date: day,
      due: progress.due,
      share: progress.due > 0 ? progress.done / progress.due : 0,
      hasEvents: eventsOn(events, day).length > 0,
      tasks: planned + closed,
      tasksDone: planned === 0 && closed > 0,
      notes: notes.some(note => note.day === day),
    };
  });
}

export function hourWindow(events: CalendarEvent[], fromHour: number, toHour: number): [number, number] {
  let from = fromHour;
  let to = toHour;
  for (const event of events) {
    const start = Math.floor(minutesOf(event.time) / 60);
    const end = Math.ceil((minutesOf(event.time) + event.durationMin) / 60);
    if (start < from) from = start;
    if (end > to) to = Math.min(23, end);
  }
  return [from, to];
}

export function headline(input: {
  isToday: boolean;
  habitsDue: number;
  habitsDone: number;
  plannedCount: number;
  closedCount: number;
}): string {
  if (!input.isToday) return "widok historyczny";
  const left: string[] = [];
  const habitsLeft = input.habitsDue - input.habitsDone;
  if (habitsLeft > 0) left.push(habitsLeft === 1 ? "1 nawyk" : `${habitsLeft} nawyki`);
  if (input.plannedCount > 0) left.push(input.plannedCount === 1 ? "1 zadanie" : `${input.plannedCount} zadania`);
  if (left.length > 0) return `zostało: ${left.join(" · ")}`;
  return input.habitsDue + input.plannedCount + input.closedCount > 0 ? "wszystko zamknięte" : "dzień bez planu";
}

export function statTiles(input: {
  habitsDue: number;
  habitsDone: number;
  plannedCount: number;
  closedCount: number;
  events: CalendarEvent[];
  noteCount: number;
}): StatTile[] {
  const taskTotal = input.closedCount + input.plannedCount;
  return [
    {
      label: "nawyki",
      value: `${input.habitsDone}/${input.habitsDue}`,
      share: input.habitsDue > 0 ? input.habitsDone / input.habitsDue : 0,
      full: input.habitsDue > 0 && input.habitsDone === input.habitsDue,
    },
    {
      label: "zadania",
      value: `${input.closedCount}/${taskTotal}`,
      share: taskTotal > 0 ? input.closedCount / taskTotal : 0,
      full: input.plannedCount === 0 && input.closedCount > 0,
    },
    {
      label: "wydarzenia",
      value: String(input.events.length),
      sub: input.events[0] ? `najbliższe ${input.events[0].time}` : "pusty kalendarz",
    },
    {
      label: "wpisy",
      value: String(input.noteCount),
      sub: input.noteCount === 0 ? "bez notatek" : input.noteCount === 1 ? "notatka" : "notatki",
    },
  ];
}

export const plural = (count: number, one: string, few: string, many: string) => {
  const tens = count % 100;
  const units = count % 10;
  const word = count === 1 ? one : units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
  return `${count} ${word}`;
};

export const habitsWord = (count: number) => plural(count, "nawyk", "nawyki", "nawyków");
export const tasksWord = (count: number) => plural(count, "zadanie", "zadania", "zadań");
export const eventsWord = (count: number) => plural(count, "wydarzenie", "wydarzenia", "wydarzeń");

/** Jedno zdanie pod nazwą dnia: co zostało, bez wyrzutów, gdy nic nie zostało albo nic nie było. */
export function daySummary(input: {
  when: "past" | "today" | "future";
  habitsDue: number;
  habitsDone: number;
  open: number;
  closed: number;
  events: number;
}): string {
  const { when, habitsDue, habitsDone, open, closed, events } = input;
  const join = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(", ")} i ${parts.at(-1)}` : parts[0] ?? "");
  if (when === "past") {
    const parts = [habitsDue > 0 ? `${habitsDone} z ${habitsDue} ${habitsDue === 1 ? "nawyku" : "nawyków"}` : "", closed > 0 ? tasksWord(closed) : ""].filter(Boolean);
    return parts.length ? `Zrobione: ${join(parts)}` : "Ten dzień bez wpisów";
  }
  if (when === "future") {
    const parts = [open > 0 ? tasksWord(open) : "", events > 0 ? eventsWord(events) : ""].filter(Boolean);
    return parts.length ? `Zaplanowane: ${join(parts)}` : "Nic jeszcze nie zaplanowane";
  }
  const left = [habitsDue - habitsDone > 0 ? habitsWord(habitsDue - habitsDone) : "", open > 0 ? tasksWord(open) : ""].filter(Boolean);
  if (left.length) return `Przed tobą ${join(left)}`;
  return habitsDone + closed > 0 ? "Na dziś wszystko zrobione" : "Spokojny dzień, nic nie czeka";
}
