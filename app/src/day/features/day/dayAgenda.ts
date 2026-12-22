import type { CalendarEvent, Habit, HabitLog, Todo } from "@/day/data";
import { eventsOn } from "@/day/features/calendar/eventOccurrences";
import { consistency, dayProgress, historyEnd, isDone, streakOf } from "@/day/features/habits/habitRhythm";
import { addDays, minutesOf } from "@/day/lib/day";
import { closedOn, plannedOn } from "./dayPlan";

export type Moment = "past" | "now" | "next" | "later";

export interface TimedItem {
  event: CalendarEvent;
  start: number;
  end: number;
  moment: Moment;
}

export type UpNext = { kind: "event"; item: TimedItem; minutes: number } | { kind: "task"; todo: Todo };

export interface DayAgenda {
  timed: TimedItem[];
  past: number;
  nowAt: number;
  open: Todo[];
  carried: number;
  done: Todo[];
  upNext: UpNext | null;
  empty: boolean;
}

export function dayAgenda(input: { events: CalendarEvent[]; todos: Todo[]; date: string; today: string; now: number }): DayAgenda {
  const { events, todos, date, today, now } = input;
  const isToday = date === today;
  let nextFound = false;
  const timed = eventsOn(events, date).map<TimedItem>(event => {
    const start = minutesOf(event.time);
    const end = start + event.durationMin;
    let moment: Moment = date < today ? "past" : "later";
    if (isToday) {
      if (end <= now) moment = "past";
      else if (start <= now) moment = "now";
      else if (!nextFound) {
        moment = "next";
        nextFound = true;
      }
    }
    return { event, start, end, moment };
  });
  const past = timed.filter(item => item.moment === "past").length;
  const firstAhead = timed.findIndex(item => item.start > now);
  const nowAt = isToday ? (firstAhead < 0 ? timed.length : firstAhead) : -1;
  const open = plannedOn(todos, date, today);
  const carried = open.filter(todo => todo.plannedFor && todo.plannedFor < date).length;
  const done = closedOn(todos, date).filter(todo => !open.some(item => item.id === todo.id));
  const current = timed.find(item => item.moment === "now");
  const coming = timed.find(item => item.moment === "next");
  const upNext: UpNext | null = !isToday
    ? null
    : current
      ? { kind: "event", item: current, minutes: current.end - now }
      : coming
        ? { kind: "event", item: coming, minutes: coming.start - now }
        : open[0]
          ? { kind: "task", todo: open[0] }
          : null;
  return { timed, past, nowAt, open, carried, done, upNext, empty: timed.length + open.length + done.length === 0 };
}

export interface HabitTile {
  habit: Habit;
  done: boolean;
  streak: number;
  rate: number | null;
  locked: boolean;
}

export function habitTiles(habits: Habit[], log: HabitLog, date: string, today: string): HabitTile[] {
  const upTo = historyEnd(date, today);
  return dayProgress(habits, log, date).habits.map(habit => {
    const done = isDone(log, date, habit.id);
    const counted = done ? upTo : addDays(upTo, -1);
    return {
      habit,
      done,
      streak: streakOf(habit, log, counted),
      rate: consistency(habit, log, counted, 30),
      locked: date > today,
    };
  });
}

export function untilLabel(minutes: number): string {
  if (minutes < 1) return "teraz";
  if (minutes < 60) return `za ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `za ${hours} h ${rest} min` : `za ${hours} h`;
}
