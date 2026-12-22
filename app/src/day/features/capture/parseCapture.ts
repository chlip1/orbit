import type { EventInput, HabitInput, Repeat, TodoInput } from "@/day/data";
import { addDays, addMonths, daysBetween, minutesOf, shortLabel, timeOfMinutes, weekStart, weekdayIndex } from "@/day/lib/day";
import { daysLabel } from "@/day/features/habits/habitRhythm";

export type CaptureKind = "todo" | "event" | "habit" | "note" | "goal";
export type Literal = "date" | "time" | "repeat";

export interface CaptureContext {
  today: string;
  date: string;
  now?: string;
  kind?: CaptureKind;
  fallback?: CaptureKind;
  literal?: readonly Literal[];
}

export interface Capture {
  kind: CaptureKind;
  inferred: boolean;
  title: string;
  date: string | null;
  time: string | null;
  durationMin: number;
  repeat: Repeat | null;
  days: number[] | null;
  someday: boolean;
  said: Partial<Record<Literal, string>>;
  ready: boolean;
}

export type CaptureAction =
  | { kind: "todo"; input: TodoInput }
  | { kind: "event"; input: EventInput }
  | { kind: "habit"; input: HabitInput }
  | { kind: "note"; text: string; day: string }
  | { kind: "goal"; week: string; text: string };

type TokenType = "prefix" | "date" | "time" | "duration" | "repeat" | "someday";

interface Token {
  type: TokenType;
  start: number;
  end: number;
}

const FOLD: Record<string, string> = { ą: "[ąa]", ć: "[ćc]", ę: "[ęe]", ł: "[łl]", ń: "[ńn]", ó: "[óo]", ś: "[śs]", ź: "[źżz]", ż: "[żźz]" };
const fold = (pattern: string) => pattern.replace(/[ąćęłńóśźż]/g, letter => FOLD[letter]!);
const EDGE_BEFORE = "(?<![\\p{L}\\p{N}])";
const EDGE_AFTER = "(?![\\p{L}\\p{N}])";
const words = (pattern: string) => new RegExp(`${EDGE_BEFORE}(?:${fold(pattern)})${EDGE_AFTER}`, "giu");
const exact = (pattern: string) => new RegExp(`^(?:${fold(pattern)})$`, "iu");

const DAY_ONE = ["poniedziałek", "wtorek", "środa|środę", "czwartek", "piątek", "sobota|sobotę", "niedziela|niedzielę"];
const DAY_MANY = ["poniedziałki", "wtorki", "środy", "czwartki", "piątki", "soboty", "niedziele"];
const ONE = DAY_ONE.join("|");
const MANY = DAY_MANY.join("|");
const dayOf = (text: string, forms: string[]) => forms.findIndex(form => exact(form).test(text));

const MONTHS = [
  "stycznia|sty",
  "lutego|lut",
  "marca|mar",
  "kwietnia|kwi",
  "maja|maj",
  "czerwca|cze",
  "lipca|lip",
  "sierpnia|sie",
  "września|wrz",
  "października|paź",
  "listopada|lis",
  "grudnia|gru",
];

const COUNTS: Record<string, number> = { jeden: 1, jedną: 1, dwa: 2, dwie: 2, trzy: 3, cztery: 4, pięć: 5, sześć: 6, siedem: 7, osiem: 8, dziewięć: 9, dziesięć: 10 };
const countOf = (text: string | undefined) => {
  if (!text) return 1;
  if (/^\d+$/.test(text)) return Number(text);
  const key = Object.keys(COUNTS).find(name => exact(name).test(text));
  return key ? COUNTS[key]! : 1;
};

const PREFIXES: [string, CaptureKind][] = [
  ["nawyk", "habit"],
  ["notatka|notka|myśl|wpis", "note"],
  ["cel|cel tygodnia", "goal"],
  ["zadanie|todo", "todo"],
  ["wydarzenie|termin", "event"],
];

const UNIT_AFTER = `(?!\\s*(?:km|m|kg|g|l|ml|zł|pln|szt|x|razy|min|minut|h|godz|%|stron|str|dni|osob|osób|tyg)${EDGE_AFTER})`;
const DASH = "\\s*(?:-|–|—|do)\\s*";

const validTime = (hour: number, minute: number) => hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
const hhmm = (hour: number, minute: number) => timeOfMinutes(hour * 60 + minute);

const isoOf = (year: number, month: number, day: number) => {
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return check.getUTCMonth() + 1 === month && check.getUTCDate() === day ? iso : null;
};

const fullYear = (text: string | undefined, fallback: number) => (!text ? fallback : text.length === 2 ? 2000 + Number(text) : Number(text));

const nextOn = (from: string, weekday: number) => addDays(from, (weekday - weekdayIndex(from) + 7) % 7);

interface Found<T> {
  start: number;
  end: number;
  value: T;
}

function find<T>(text: string, tokens: Token[], pattern: RegExp, read: (match: RegExpExecArray) => T | null): Found<T> | null {
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (tokens.some(token => start < token.end && token.start < end)) continue;
    const value = read(match as RegExpExecArray);
    if (value !== null) return { start, end, value };
  }
  return null;
}

function earliest<T>(hits: (Found<T> | null)[]): Found<T> | null {
  return hits.reduce<Found<T> | null>((best, hit) => (hit && (!best || hit.start < best.start) ? hit : best), null);
}

interface Recurrence {
  repeat: Repeat;
  days: number[] | null;
}

function findRecurrence(text: string, tokens: Token[]): Found<Recurrence> | null {
  return earliest<Recurrence>([
    find(text, tokens, words("codziennie|co dzień|co dziennie|każdego dnia|dzień w dzień"), () => ({ repeat: "daily", days: null })),
    find(text, tokens, words("w dni robocze|w dni powszednie|od poniedziałku do piątku|(?:w )?pn ?[-–] ?pt"), () => ({ repeat: "weekly", days: [0, 1, 2, 3, 4] })),
    find(text, tokens, words(`(?:co|w każdy|w każdą|każdy|każdą) (${ONE})`), match => {
      const day = dayOf(match[1]!, DAY_ONE);
      return day < 0 ? null : { repeat: "weekly", days: [day] };
    }),
    find(text, tokens, words(`w (?:${MANY})(?:\\s*(?:,|i|oraz)\\s*(?:${MANY}))*`), match => {
      const days = DAY_MANY.map((form, index) => (new RegExp(`${EDGE_BEFORE}(?:${fold(form)})${EDGE_AFTER}`, "iu").test(match[0]) ? index : -1)).filter(day => day >= 0);
      return days.length ? { repeat: "weekly", days } : null;
    }),
    find(text, tokens, words("co tydzień|cotygodniowo|raz w tygodniu|co tydzien"), () => ({ repeat: "weekly", days: null })),
    find(text, tokens, words("co miesiąc|comiesięcznie|raz w miesiącu"), () => ({ repeat: "monthly", days: null })),
  ]);
}

function findDate(text: string, tokens: Token[], today: string): Found<string> | null {
  const year = Number(today.slice(0, 4));
  const ahead = (iso: string | null, explicitYear: boolean) => (iso && !explicitYear && iso < today ? iso.replace(/^\d{4}/, String(year + 1)) : iso);
  return earliest<string>([
    find(text, tokens, words("(?:na )?(dziś|dzisiaj|jutro|pojutrze|wczoraj)"), match => {
      const said = match[1]!;
      if (exact("dziś|dzisiaj").test(said)) return today;
      if (exact("jutro").test(said)) return addDays(today, 1);
      if (exact("pojutrze").test(said)) return addDays(today, 2);
      return addDays(today, -1);
    }),
    find(text, tokens, words(`za (\\d{1,2}|${Object.keys(COUNTS).join("|")})? ?(dni|dzień|tydzień|tygodnie|tygodni|miesiąc|miesiące|miesięcy)`), match => {
      const count = countOf(match[1]);
      const unit = match[2]!;
      if (exact("dni|dzień").test(unit)) return addDays(today, count);
      if (exact("tydzień|tygodnie|tygodni").test(unit)) return addDays(today, 7 * count);
      return addMonths(today, count);
    }),
    find(text, tokens, words("(?:w|na) (?:przyszłym|następnym) tygodniu|na (?:przyszły|następny) tydzień"), () => addDays(weekStart(today), 7)),
    find(text, tokens, words("(?:w|na) (?:ten )?weekend"), () => (weekdayIndex(today) === 6 ? today : nextOn(today, 5))),
    find(text, tokens, words(`(?:(?:w|we|na) )?(?:(przyszły|przyszłą|następny|następną) )?(${ONE})`), match => {
      const day = dayOf(match[2]!, DAY_ONE);
      if (day < 0) return null;
      return match[1] ? addDays(weekStart(today), 7 + day) : nextOn(today, day);
    }),
    find(text, tokens, new RegExp(`${EDGE_BEFORE}(?:na |dnia )?(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2}))?(?![\\p{L}\\p{N}]|[.:]\\d)`, "giu"), match =>
      ahead(isoOf(fullYear(match[3], year), Number(match[2]), Number(match[1])), Boolean(match[3])),
    ),
    find(text, tokens, words(`(?:na |dnia )?(\\d{1,2}) (${MONTHS.join("|")})(?: (\\d{4}))?`), match => {
      const month = MONTHS.findIndex(form => exact(form).test(match[2]!)) + 1;
      return ahead(isoOf(fullYear(match[3], year), month, Number(match[1])), Boolean(match[3]));
    }),
    find(text, tokens, new RegExp(`${EDGE_BEFORE}(\\d{4})-(\\d{2})-(\\d{2})${EDGE_AFTER}`, "gu"), match => isoOf(Number(match[1]), Number(match[2]), Number(match[3]))),
  ]);
}

interface Clock {
  time: string;
  end: string | null;
}

const clockOf = (hour: string, minute: string | undefined, endHour: string | undefined, endMinute: string | undefined): Clock | null => {
  const start = [Number(hour), Number(minute ?? 0)] as const;
  if (!validTime(...start)) return null;
  if (endHour === undefined) return { time: hhmm(...start), end: null };
  const end = [Number(endHour), Number(endMinute ?? 0)] as const;
  if (!validTime(...end)) return null;
  return { time: hhmm(...start), end: minutesOf(hhmm(...end)) > minutesOf(hhmm(...start)) ? hhmm(...end) : null };
};

function findTime(text: string, tokens: Token[], anchors: Token[]): Found<Clock> | null {
  const spoken = find(
    text,
    tokens,
    new RegExp(`${EDGE_BEFORE}(?:o|od|godz\\.?|godzina|godzinie)\\s+(\\d{1,2})(?:[:.](\\d{2}))?(?:${DASH}(\\d{1,2})(?:[:.](\\d{2}))?)?${EDGE_AFTER}${UNIT_AFTER}`, "giu"),
    match => clockOf(match[1]!, match[2], match[3], match[4]),
  );
  if (spoken) return spoken;
  const written = find(text, tokens, new RegExp(`${EDGE_BEFORE}(\\d{1,2})(?:[:.](\\d{2}))?(?:${DASH}(\\d{1,2})(?:[:.](\\d{2}))?)?${EDGE_AFTER}`, "giu"), match =>
    match[2] === undefined && match[4] === undefined ? null : clockOf(match[1]!, match[2], match[3], match[4]),
  );
  if (written) return written;
  for (const anchor of anchors) {
    const rest = text.slice(anchor.end);
    const match = new RegExp(`^\\s+(\\d{1,2})(?:${DASH}(\\d{1,2}))?${EDGE_AFTER}(?![.:]\\d)${UNIT_AFTER}`, "iu").exec(rest);
    if (!match) continue;
    const hour = Number(match[1]);
    if (hour < 5 || hour > 23) continue;
    const clock = clockOf(match[1]!, undefined, match[2], undefined);
    const start = anchor.end + match[0].length - match[0].trimStart().length;
    if (clock && !tokens.some(token => start < token.end && token.start < anchor.end + match[0].length)) return { start, end: anchor.end + match[0].length, value: clock };
  }
  return null;
}

function findDuration(text: string, tokens: Token[]): Found<number> | null {
  return earliest<number>([
    find(text, tokens, words("(?:przez )?(\\d{1,3}) ?(min|minut|minuty|minutę|h|godz\\.?|godzin|godziny|godzinę)"), match => {
      const amount = Number(match[1]);
      const minutes = exact("min|minut|minuty|minutę").test(match[2]!) ? amount : amount * 60;
      return minutes >= 5 && minutes <= 16 * 60 ? minutes : null;
    }),
    find(text, tokens, words("(?:przez )?pół godziny"), () => 30),
    find(text, tokens, words("(?:przez )?półtorej godziny"), () => 90),
    find(text, tokens, words("przez godzinę"), () => 60),
  ]);
}

const tidy = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, "")
    .trim();

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const USES: Record<CaptureKind, TokenType[]> = {
  event: ["prefix", "date", "time", "duration", "repeat"],
  todo: ["prefix", "date", "repeat", "someday"],
  habit: ["prefix", "repeat"],
  goal: ["prefix", "date"],
  note: ["prefix"],
};

const nextHour = (now: string | undefined) => (now ? timeOfMinutes(Math.min(23 * 60, (Math.floor(minutesOf(now) / 60) + 1) * 60)) : "09:00");

export function parseCapture(input: string, context: CaptureContext): Capture {
  const text = input.replace(/\s+$/, "");
  const literal = new Set(context.literal ?? []);
  const tokens: Token[] = [];
  const said: Partial<Record<Literal, string>> = {};
  const add = (type: TokenType, hit: { start: number; end: number }) => {
    const token = { type, start: hit.start, end: hit.end };
    tokens.push(token);
    return token;
  };

  let prefixKind: CaptureKind | null = null;
  for (const [pattern, kind] of PREFIXES) {
    const match = new RegExp(`^\\s*(?:${fold(pattern)})\\s*:\\s*`, "iu").exec(text);
    if (match) {
      prefixKind = kind;
      add("prefix", { start: 0, end: match[0].length });
      break;
    }
  }

  const multiline = /\n/.test(text.trim());
  const skipAll = prefixKind === "note" || context.kind === "note" || (!context.kind && !prefixKind && multiline);

  let recurrence: Recurrence | null = null;
  let date: string | null = null;
  let clock: Clock | null = null;
  let duration: number | null = null;
  let someday = false;
  const anchors: Token[] = [];

  if (!skipAll) {
    if (!literal.has("repeat")) {
      const hit = findRecurrence(text, tokens);
      if (hit) {
        recurrence = hit.value;
        anchors.push(add("repeat", hit));
      }
    }
    if (!literal.has("time")) {
      const early = findTime(text, tokens, []);
      if (early && /^\s*(?:o|od|godz)/iu.test(text.slice(early.start))) {
        clock = early.value;
        add("time", early);
      }
    }
    if (!literal.has("date")) {
      const hit = findDate(text, tokens, context.today);
      if (hit) {
        date = hit.value;
        anchors.unshift(add("date", hit));
      } else {
        const later = find(text, tokens, words("kiedyś|bez daty|bez terminu|na później|na kiedyś"), () => true);
        if (later) {
          someday = true;
          add("someday", later);
        }
      }
    }
    if (!literal.has("time") && !clock) {
      const hit = findTime(text, tokens, anchors);
      if (hit) {
        clock = hit.value;
        add("time", hit);
      }
    }
    const span = findDuration(text, tokens);
    if (span) {
      duration = span.value;
      add("duration", span);
    }
  }

  const habitLike = recurrence !== null && (recurrence.repeat === "daily" || recurrence.days !== null);
  const inferredKind: CaptureKind = multiline ? "note" : clock ? "event" : habitLike && !date ? "habit" : (context.fallback ?? "todo");
  const kind = context.kind ?? prefixKind ?? inferredKind;
  const inferred = !context.kind && !prefixKind;
  const used = new Set<TokenType>(USES[kind]);
  if (kind === "habit" && recurrence?.repeat === "monthly") used.delete("repeat");
  if (kind === "todo" && someday) used.delete("date");
  if (kind === "event" && !clock) used.delete("duration");

  const kept = tokens.filter(token => used.has(token.type)).sort((left, right) => left.start - right.start);
  let rest = "";
  let cursor = 0;
  for (const token of kept) {
    rest += `${text.slice(cursor, token.start)} `;
    cursor = token.end;
  }
  rest += text.slice(cursor);
  const raw = kind === "note" ? text.slice(kept.find(token => token.type === "prefix")?.end ?? 0).trim() : tidy(rest);
  const title = kind === "note" ? raw : capitalize(raw);

  for (const token of kept) {
    if (token.type === "date" || token.type === "time" || token.type === "repeat") said[token.type] = tidy(text.slice(token.start, token.end));
  }

  const usedDate = used.has("date") ? date : null;
  const usedRepeat = used.has("repeat") ? recurrence : null;
  const baseDay = usedDate ?? context.date;

  let finalDate: string | null = null;
  let time: string | null = null;
  let durationMin = 60;
  let repeat: Repeat | null = null;
  let days: number[] | null = null;

  if (kind === "event") {
    const firstDays = usedRepeat?.days;
    finalDate = !usedDate && firstDays?.length ? firstDays.map(day => nextOn(context.date, day)).sort()[0]! : baseDay;
    time = clock?.time ?? (finalDate === context.today ? nextHour(context.now) : "09:00");
    durationMin = clock?.end ? minutesOf(clock.end) - minutesOf(clock.time) : (duration ?? 60);
    repeat = usedRepeat?.repeat ?? null;
    days = repeat === "weekly" ? (usedRepeat?.days ?? null) : null;
  } else if (kind === "todo") {
    repeat = usedRepeat?.repeat ?? null;
    const firstDays = usedRepeat?.days;
    finalDate = someday && !usedDate ? null : !usedDate && firstDays?.length ? firstDays.map(day => nextOn(context.date, day)).sort()[0]! : baseDay;
  } else if (kind === "habit") {
    repeat = usedRepeat?.repeat ?? "daily";
    days = usedRepeat?.days ?? (usedRepeat?.repeat === "weekly" ? [weekdayIndex(context.date)] : null);
  } else {
    finalDate = baseDay;
  }

  return {
    kind,
    inferred,
    title,
    date: finalDate,
    time,
    durationMin,
    repeat,
    days,
    someday: kind === "todo" && finalDate === null,
    said,
    ready: title.trim().length > 0,
  };
}

export function captureAction(capture: Capture): CaptureAction | null {
  if (!capture.ready) return null;
  const text = capture.title.trim();
  switch (capture.kind) {
    case "todo":
      return { kind: "todo", input: { text: text.slice(0, 300), ...(capture.date && { plannedFor: capture.date }), ...(capture.repeat && { repeat: capture.repeat }) } };
    case "event":
      return {
        kind: "event",
        input: {
          title: text.slice(0, 120),
          date: capture.date!,
          time: capture.time!,
          durationMin: capture.durationMin,
          ...(capture.repeat && { repeat: capture.repeat }),
          ...(capture.repeat === "weekly" && capture.days?.length && { days: capture.days }),
        },
      };
    case "habit": {
      const days = capture.days ?? [0, 1, 2, 3, 4, 5, 6];
      const all = days.length === 7;
      const work = days.length === 5 && [0, 1, 2, 3, 4].every(day => days.includes(day));
      return { kind: "habit", input: { name: text.slice(0, 80), ...(all ? { cadence: "daily" } : work ? { cadence: "weekdays" } : { cadence: "custom", days: [...days].sort() }) } };
    }
    case "goal":
      return { kind: "goal", week: weekStart(capture.date!), text: text.slice(0, 200) };
    case "note":
      return { kind: "note", text, day: capture.date! };
  }
}

export const KIND_LABEL: Record<CaptureKind, string> = { todo: "Zadanie", event: "Wydarzenie", habit: "Nawyk", note: "Notatka", goal: "Cel tygodnia" };

const WEEKDAY_SHORT = ["pn", "wt", "śr", "cz", "pt", "so", "nd"];

export function whenLabel(date: string, today: string): string {
  const diff = daysBetween(today, date);
  const base = `${WEEKDAY_SHORT[weekdayIndex(date)]} ${shortLabel(date)}`;
  if (diff === 0) return "dziś";
  if (diff === 1) return `jutro, ${base}`;
  if (diff === 2) return `pojutrze, ${base}`;
  if (diff === -1) return `wczoraj, ${base}`;
  return base;
}

const REPEAT_LABEL: Record<Repeat, string> = { daily: "codziennie", weekly: "co tydzień", monthly: "co miesiąc" };

export interface CapturePart {
  text: string;
  source?: Literal;
}

export function describeCapture(capture: Capture, today: string): CapturePart[] {
  const parts: CapturePart[] = [];
  const from = (source: Literal) => (capture.said[source] ? { source } : {});
  if (capture.kind === "event") {
    parts.push({ text: whenLabel(capture.date!, today), ...from("date") });
    parts.push({ text: `${capture.time}–${timeOfMinutes(minutesOf(capture.time!) + capture.durationMin)}`, ...from("time") });
  }
  if (capture.kind === "todo") parts.push(capture.date ? { text: whenLabel(capture.date, today), ...from("date") } : { text: "bez dnia" });
  if (capture.kind === "goal") {
    const week = weekStart(capture.date!);
    parts.push({ text: week === weekStart(today) ? "ten tydzień" : `tydzień od ${shortLabel(week)}`, ...from("date") });
  }
  if (capture.kind === "note") parts.push({ text: capture.date === today ? "z dziś" : whenLabel(capture.date!, today) });
  if (capture.kind === "habit") parts.push({ text: daysLabel(capture.days ?? [0, 1, 2, 3, 4, 5, 6]), ...from("repeat") });
  else if (capture.repeat)
    parts.push({ text: capture.repeat === "weekly" && capture.days?.length ? `co tydzień: ${daysLabel(capture.days)}` : REPEAT_LABEL[capture.repeat], ...from("repeat") });
  return parts;
}
