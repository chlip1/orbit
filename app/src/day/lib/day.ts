import { useEffect, useState } from "react";

const ISO_FORMAT = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" });
const TIME_FORMAT = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
});

const WEEKDAYS = ["nd", "pn", "wt", "śr", "cz", "pt", "so"];
const WEEKDAYS_LONG = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
const MONTHS_SHORT = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const MONTHS_GENITIVE = [
  "stycznia",
  "lutego",
  "marca",
  "kwietnia",
  "maja",
  "czerwca",
  "lipca",
  "sierpnia",
  "września",
  "października",
  "listopada",
  "grudnia",
];
const MONTHS_LONG = [
  "styczeń",
  "luty",
  "marzec",
  "kwiecień",
  "maj",
  "czerwiec",
  "lipiec",
  "sierpień",
  "wrzesień",
  "październik",
  "listopad",
  "grudzień",
];

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const isoDay = (d: Date = new Date()) => ISO_FORMAT.format(d);
export const localTime = (iso: string) => TIME_FORMAT.format(new Date(iso));

const utc = (date: string) => new Date(`${date}T00:00:00Z`);

export function addDays(date: string, days: number) {
  const d = utc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMonths(date: string, months: number) {
  const d = utc(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

export const weekdayIndex = (date: string) => (utc(date).getUTCDay() + 6) % 7;

export function daysInMonth(date: string) {
  const d = utc(date);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const timeOfMinutes = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const weekStart = (date: string) => addDays(date, -weekdayIndex(date));

export const weekDays = (date: string) => {
  const monday = weekStart(date);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

export function daysBetween(from: string, to: string) {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

export function dayLabel(date: string) {
  const d = utc(date);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]}`;
}

export function longDayLabel(date: string) {
  const d = utc(date);
  return `${WEEKDAYS_LONG[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS_GENITIVE[d.getUTCMonth()]}`;
}

export function shortLabel(date: string) {
  const d = utc(date);
  return `${d.getUTCDate()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string) {
  const d = utc(`${month}-01`);
  return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function weekLabel(date: string) {
  const monday = weekStart(date);
  const sunday = addDays(monday, 6);
  return `${shortLabel(monday)} – ${shortLabel(sunday)}`;
}

export function ageLabel(createdAt: string, today: string) {
  const days = daysBetween(isoDay(new Date(createdAt)), today);
  if (days <= 0) return "dziś";
  if (days === 1) return "wczoraj";
  if (days < 7) return `${days} dni`;
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? "tydzień" : `${weeks} tyg.`;
}

export function relativeDayLabel(date: string, today: string) {
  const diff = daysBetween(today, date);
  if (diff === 0) return "dziś";
  if (diff === 1) return "jutro";
  if (diff === -1) return "wczoraj";
  return dayLabel(date);
}

let current = isoDay();
const listeners = new Set<(day: string) => void>();

function refresh() {
  const next = isoDay();
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener(next);
}

if (typeof window !== "undefined") {
  window.setInterval(refresh, 30_000);
  window.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener("focus", refresh);
}

export const currentDay = () => current;

export function useToday() {
  const [day, setDay] = useState(current);
  useEffect(() => {
    setDay(current);
    listeners.add(setDay);
    return () => {
      listeners.delete(setDay);
    };
  }, []);
  return day;
}
