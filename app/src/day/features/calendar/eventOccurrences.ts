import type { CalendarEvent } from "@/day/data";
import { daysInMonth, minutesOf, weekdayIndex } from "@/day/lib/day";

export function occursOn(event: CalendarEvent, date: string) {
  if (date < event.date) return false;
  if (event.until && date > event.until) return false;
  if (event.skip?.includes(date)) return false;
  if (!event.repeat) return date === event.date;
  if (event.repeat === "daily") return true;
  if (event.repeat === "weekly") {
    const days = event.days?.length ? event.days : [weekdayIndex(event.date)];
    return days.includes(weekdayIndex(date));
  }
  const dayOfMonth = Number(event.date.slice(8, 10));
  return Number(date.slice(8, 10)) === Math.min(dayOfMonth, daysInMonth(date));
}

export const eventsOn = (events: CalendarEvent[], date: string) =>
  events.filter(event => occursOn(event, date)).sort((a, b) => a.time.localeCompare(b.time));

export interface PlacedEvent {
  event: CalendarEvent;
  start: number;
  end: number;
  column: number;
  columns: number;
}

export function layout(events: CalendarEvent[]): PlacedEvent[] {
  const sorted = [...events].sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
  const placed: PlacedEvent[] = [];
  const columnEnds: number[] = [];

  for (const event of sorted) {
    const start = minutesOf(event.time);
    const end = start + Math.max(15, event.durationMin);
    let column = columnEnds.findIndex(columnEnd => columnEnd <= start);
    if (column < 0) {
      column = columnEnds.length;
      columnEnds.push(end);
    } else columnEnds[column] = end;
    placed.push({ event, start, end, column, columns: 1 });
  }

  for (const item of placed) {
    const overlapping = placed.filter(other => other.start < item.end && item.start < other.end);
    const columns = Math.max(...overlapping.map(other => other.column)) + 1;
    for (const other of overlapping) other.columns = Math.max(other.columns, columns);
  }

  return placed;
}

export const summarize = (event: CalendarEvent) => {
  if (!event.repeat) return "jednorazowo";
  if (event.repeat === "daily") return "codziennie";
  if (event.repeat === "monthly") return "co miesiąc";
  return event.days?.length ? "wybrane dni" : "co tydzień";
};
