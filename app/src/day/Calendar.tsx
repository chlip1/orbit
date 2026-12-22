import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/design/Icon";
import { go } from "@/shell/useRoute";
import { BackLink, SectionHead, Sheet, useToast } from "@/ui";
import { useJournal, type CalendarEvent, type EventInput, type EventPatch, type Repeat } from "./data";
import { Choice } from "./Fields";
import { eventsOn, layout, summarize } from "./features/calendar/eventOccurrences";
import { eventsWord, tasksWord } from "./features/day/dayPlan";
import { WEEKDAY_LETTERS, dayProgress } from "./features/habits/habitRhythm";
import { addDays, addMonths, daysBetween, daysInMonth, isoDay, localTime, longDayLabel, minutesOf, monthLabel, shortLabel, timeOfMinutes, weekDays, weekStart, weekdayIndex } from "./lib/day";
import { useUndo } from "./useUndo";

export const START_HOUR = 6;
export const END_HOUR = 23;
const SNAP = 15;

export type EventDraft = { event?: CalendarEvent; date: string; time: string; occurrence?: string };

const REPEATS: readonly (readonly [Repeat | "none", string])[] = [
  ["none", "Nie"],
  ["daily", "Codziennie"],
  ["weekly", "Co tydzień"],
  ["monthly", "Co miesiąc"],
];

const nowMinutes = () => minutesOf(localTime(new Date().toISOString()));

export function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 === 0) return `${minutes / 60} godz.`;
  return `${Math.floor(minutes / 60)} godz. ${minutes % 60} min`;
}

export function shortDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60}`;
}

export const defaultTime = (date: string, today: string) => (date === today ? timeOfMinutes(Math.min(23, Math.floor(nowMinutes() / 60) + 1) * 60) : "12:00");

export function EventForm({
  draft,
  onTouched,
  onDone,
  onCreate,
  onPatch,
  onRemove,
}: {
  draft: EventDraft;
  onTouched: () => void;
  onDone: () => void;
  onCreate: (input: EventInput) => void;
  onPatch: (id: string, changes: EventPatch) => void;
  onRemove: (id: string) => void;
}) {
  const { event, occurrence } = draft;
  const [title, setTitle] = useState(event?.title ?? "");
  const [day, setDay] = useState(event?.date ?? draft.date);
  const [start, setStart] = useState(event?.time ?? draft.time);
  const [end, setEnd] = useState(timeOfMinutes(minutesOf(event?.time ?? draft.time) + (event?.durationMin ?? 60)));
  const [repeat, setRepeat] = useState<Repeat | "none">(event?.repeat ?? "none");
  const [days, setDays] = useState<number[]>(event?.days ?? []);
  const [until, setUntil] = useState(event?.until ?? "");
  const durationMin = Math.max(15, minutesOf(end) - minutesOf(start));

  const shiftStart = (value: string) => {
    const delta = minutesOf(value) - minutesOf(start);
    setStart(value);
    setEnd(timeOfMinutes(Math.min(24 * 60 - 15, minutesOf(end) + delta)));
  };

  const save = () => {
    const value = title.trim();
    if (!value) return;
    const shared = {
      title: value,
      date: day,
      time: start,
      durationMin,
      ...(repeat !== "none" && { repeat }),
      ...(repeat === "weekly" && days.length > 0 && { days }),
      ...(repeat !== "none" && until && { until }),
    };
    if (event)
      onPatch(event.id, {
        ...shared,
        repeat: repeat === "none" ? null : repeat,
        until: repeat !== "none" && until ? until : null,
        ...(repeat === "weekly" ? { days } : { days: [] }),
      });
    else onCreate(shared);
    onDone();
  };

  const toggleDay = (index: number) => setDays(current => (current.includes(index) ? current.filter(item => item !== index) : [...current, index].sort()));

  return (
    <form
      className="stack"
      onChange={onTouched}
      onSubmit={submit => {
        submit.preventDefault();
        save();
      }}
    >
      <label className="field">
        <span>Co się dzieje?</span>
        <input autoFocus={!event} value={title} onChange={change => setTitle(change.target.value)} maxLength={120} />
      </label>
      <div className="field">
        <span>
          Kiedy
          <em className="field-aside num">
            {shortLabel(day)} · {start}–{end} · {durationLabel(durationMin)}
          </em>
        </span>
        <div className="time-fields">
          <input type="date" value={day} onChange={change => setDay(change.target.value)} aria-label="Dzień" />
          <input type="time" step={900} value={start} onChange={change => shiftStart(change.target.value)} aria-label="Początek" />
          <input
            type="time"
            step={900}
            value={end}
            onChange={change => setEnd(minutesOf(change.target.value) > minutesOf(start) ? change.target.value : timeOfMinutes(minutesOf(start) + 15))}
            aria-label="Koniec"
          />
        </div>
      </div>
      <div className="field">
        <span>Powtarzaj</span>
        <div className="choices" role="group" aria-label="Powtarzaj">
          {REPEATS.map(([key, label]) => (
            <Choice key={key} on={repeat === key} onClick={() => setRepeat(key)}>
              {label}
            </Choice>
          ))}
        </div>
      </div>
      {repeat === "weekly" && (
        <div className="field">
          <span>Dni tygodnia</span>
          <div className="weekdays">
            {WEEKDAY_LETTERS.map((letter, index) => {
              const on = days.length ? days.includes(index) : weekdayIndex(day) === index;
              return (
                <button key={letter} type="button" className={`weekday${on ? " on" : ""}`} aria-pressed={on} onClick={() => toggleDay(index)}>
                  {letter}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {repeat !== "none" && (
        <label className="field">
          <span>
            Powtarzaj do
            {until && (
              <button type="button" className="link" onClick={() => setUntil("")}>
                bez końca
              </button>
            )}
          </span>
          <input type="date" value={until} onChange={change => setUntil(change.target.value)} />
        </label>
      )}
      {event?.repeat && occurrence && (
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            onPatch(event.id, { skip: occurrence });
            onDone();
          }}
        >
          Pomiń tylko {shortLabel(occurrence)}
        </button>
      )}
      <div className="actions">
        {event && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onRemove(event.id);
              onDone();
            }}
          >
            {event.repeat ? "Usuń serię" : "Usuń"}
          </button>
        )}
        <button type="submit" className="btn primary" disabled={!title.trim()}>
          {event ? "Zapisz" : "Dodaj wydarzenie"}
        </button>
      </div>
    </form>
  );
}

export function EventSheet({ draft, still, onClose }: { draft: EventDraft; still?: boolean; onClose: () => void }) {
  const { addEvent, patchEvent, removeEvent } = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  const [touched, setTouched] = useState(false);
  return (
    <Sheet onClose={onClose} onDismiss={() => !touched && onClose()} still={still} title={draft.event ? "Wydarzenie" : "Nowe wydarzenie"} closeLabel="Anuluj">
      <EventForm
        draft={draft}
        onTouched={() => setTouched(true)}
        onDone={onClose}
        onCreate={input => void addEvent(input).then(created => created && toast(`Dodane wydarzenie, ${shortLabel(created.date)} o ${created.time}`))}
        onPatch={(id, changes) => {
          patchEvent(id, changes);
          if (changes.skip) undoable("Pominięte tylko tego dnia", () => patchEvent(id, { unskip: changes.skip }));
        }}
        onRemove={id => undoable("Wydarzenie usunięte", removeEvent(id))}
      />
    </Sheet>
  );
}

function TimeGrid({
  dates,
  events,
  today,
  hourPx = 52,
  onPick,
  onSlot,
}: {
  dates: string[];
  events: CalendarEvent[];
  today: string;
  hourPx?: number;
  onPick: (event: CalendarEvent, occurrence: string) => void;
  onSlot: (date: string, time: string) => void;
}) {
  const hours = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => START_HOUR + index);
  const height = hours.length * hourPx;
  const topOf = (minutes: number) => ((minutes - START_HOUR * 60) / 60) * hourPx;
  const nowTop = dates.includes(today) ? topOf(nowMinutes()) : null;

  return (
    <div className="tgrid" style={{ height }}>
      {hours.map(hour => (
        <div key={hour} className="tgrid-hour" style={{ height: hourPx }}>
          <span className="num">{String(hour).padStart(2, "0")}:00</span>
        </div>
      ))}
      <div className="tgrid-cols">
        {dates.map(date => (
          <div key={date} className={`tgrid-col${date === today ? " today" : ""}`}>
            <button
              type="button"
              className="tgrid-slot"
              aria-label={`Dodaj wydarzenie ${shortLabel(date)}`}
              onClick={click => {
                const bounds = click.currentTarget.getBoundingClientRect();
                const minutes = START_HOUR * 60 + Math.round((((click.clientY - bounds.top) / hourPx) * 60) / SNAP) * SNAP;
                onSlot(date, timeOfMinutes(Math.max(0, Math.min(END_HOUR * 60 + 45, minutes))));
              }}
            />
            {layout(eventsOn(events, date)).map(item => {
              const width = 100 / item.columns;
              return (
                <button
                  key={item.event.id}
                  type="button"
                  className={`tgrid-event${item.event.repeat ? " rep" : ""}`}
                  style={{
                    top: topOf(item.start),
                    height: Math.max(18, ((item.end - item.start) / 60) * hourPx - 2),
                    left: `${item.column * width}%`,
                    width: `calc(${width}% - 3px)`,
                  }}
                  title={`${item.event.time} · ${item.event.title} · ${summarize(item.event)}`}
                  onClick={() => onPick(item.event, date)}
                >
                  <span className="num">{item.event.time}</span> {item.event.title}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {nowTop !== null && nowTop >= 0 && nowTop <= height && <div className="tgrid-now" style={{ top: nowTop }} />}
    </div>
  );
}

const monthCells = (anchor: string) => {
  const start = weekStart(`${anchor.slice(0, 7)}-01`);
  const last = `${anchor.slice(0, 7)}-${String(daysInMonth(anchor)).padStart(2, "0")}`;
  const weeks = Math.ceil((daysBetween(start, last) + 1) / 7);
  return Array.from({ length: weeks * 7 }, (_, index) => addDays(start, index));
};

const weekRange = (date: string) => {
  const monday = weekStart(date);
  const sunday = addDays(monday, 6);
  const [, first = ""] = longDayLabel(monday).split(", ");
  const [, last = ""] = longDayLabel(sunday).split(", ");
  return monday.slice(5, 7) === sunday.slice(5, 7) ? `${Number(monday.slice(8, 10))}–${last}` : `${first} – ${last}`;
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function CalendarScreen({ date, today, onDate }: { date: string; today: string; onDate: (date: string) => void }) {
  const { events, todos, habits, log } = useJournal();
  const [sheet, setSheet] = useState<EventDraft | null>(null);
  const [month, setMonth] = useState(date.slice(0, 7));
  const [wide] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => setMonth(date.slice(0, 7)), [date]);
  const cells = useMemo(() => monthCells(`${month}-01`), [month]);
  const days = useMemo(() => weekDays(date), [date]);
  const week = weekStart(date);

  const dayStats = (day: string) => ({
    events: eventsOn(events, day),
    tasks: todos.filter(todo => !todo.done && todo.plannedFor === day),
    done: todos.filter(todo => todo.done && todo.doneAt && isoDay(new Date(todo.doneAt)) === day).length,
    habits: dayProgress(habits, log, day),
  });

  const shift = (months: number) => setMonth(addMonths(`${month}-01`, months).slice(0, 7));
  const open = (day: string) => {
    onDate(day);
    go("#/dzien");
  };

  return (
    <div className="page page-wide day cal">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head cal-head">
        <div className="head-row">
          <h1>{capital(monthLabel(month))}</h1>
          <span className="head-tools">
            {(date !== today || month !== today.slice(0, 7)) && (
              <button type="button" className="btn small" onClick={() => (date === today ? setMonth(today.slice(0, 7)) : onDate(today))}>
                Dziś
              </button>
            )}
            <button type="button" className="btn icon-only" aria-label="Poprzedni miesiąc" onClick={() => shift(-1)}>
              <Icon name="left" />
            </button>
            <button type="button" className="btn icon-only" aria-label="Następny miesiąc" onClick={() => shift(1)}>
              <Icon name="right" />
            </button>
          </span>
        </div>
      </header>

      <div className="cal-cols">
        <div>
          <section
            className="month-card"
            aria-label={`${monthLabel(month)}; dotknij dnia, żeby go otworzyć`}
            onTouchStart={event => (swipe.current = { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY })}
            onTouchEnd={event => {
              const start = swipe.current;
              swipe.current = null;
              if (!start) return;
              const dx = event.changedTouches[0]!.clientX - start.x;
              const dy = event.changedTouches[0]!.clientY - start.y;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx < 0 ? 1 : -1);
            }}
          >
            <div className="month">
              {WEEKDAY_LETTERS.map(letter => (
                <span key={letter} className="month-wd" aria-hidden="true">
                  {letter}
                </span>
              ))}
              {cells.map(day => {
                const stats = dayStats(day);
                const outside = day.slice(0, 7) !== month;
                const inWeek = weekStart(day) === week;
                return (
                  <button
                    key={day}
                    type="button"
                    className={`month-cell${outside ? " out" : ""}${day === today ? " today" : ""}${day === date ? " sel" : ""}${inWeek ? " wk" : ""}`}
                    aria-pressed={day === date}
                    onClick={() => (wide ? onDate(day) : open(day))}
                    aria-label={`${longDayLabel(day)}${day === today ? ", dziś" : ""}${stats.events.length ? `, ${eventsWord(stats.events.length)}` : ""}${stats.tasks.length ? `, ${tasksWord(stats.tasks.length)}` : ""}`}
                  >
                    <b className="num">{Number(day.slice(8, 10))}</b>
                    <span className="month-dots" aria-hidden="true">
                      {stats.events.slice(0, 3).map(event => (
                        <i key={event.id} className="ev" />
                      ))}
                      {stats.tasks.length > 0 && <i className="task" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        <section className="sec cal-week" aria-labelledby="sec-week">
          <SectionHead title={weekRange(date)} id="sec-week">
            <span className="sec-meta">{week === weekStart(today) ? "ten tydzień" : week > weekStart(today) ? "przed tobą" : "minęło"}</span>
          </SectionHead>
          <ol className="week-agenda">
            {days.map(day => {
              const stats = dayStats(day);
              const quiet = stats.events.length === 0 && stats.tasks.length === 0;
              return (
                <li key={day} className={`wa-day${day === today ? " today" : ""}${day === date ? " sel" : ""}${quiet ? " quiet" : ""}`}>
                  <button type="button" className="wa-head" onClick={() => open(day)} aria-label={`Otwórz ${longDayLabel(day)}`}>
                    <span className="wa-date">
                      <b>{WEEKDAY_LETTERS[weekdayIndex(day)]}</b>
                      <span className="num">{Number(day.slice(8, 10))}</span>
                    </span>
                    <span className="wa-sum">
                      {day === today ? "Dziś" : quiet ? "wolne" : [stats.events.length > 0 && eventsWord(stats.events.length), stats.tasks.length > 0 && tasksWord(stats.tasks.length)].filter(Boolean).join(" · ")}
                    </span>
                    {day <= today && stats.habits.due > 0 && (
                      <span className={`wa-habits num${stats.habits.done === stats.habits.due ? " full" : ""}`}>
                        {stats.habits.done}/{stats.habits.due}
                      </span>
                    )}
                    <Icon name="right" />
                  </button>
                  {(stats.events.length > 0 || stats.tasks.length > 0) && (
                    <ul className="wa-items">
                      {stats.events.map(event => (
                        <li key={event.id}>
                          <button type="button" className="wa-item" onClick={() => setSheet({ event, date: event.date, time: event.time, occurrence: day })}>
                            <span className="num">{event.time}</span>
                            <span className="wa-text">{event.title}</span>
                          </button>
                        </li>
                      ))}
                      {stats.tasks.slice(0, 3).map(todo => (
                        <li key={todo.id}>
                          <button type="button" className="wa-item wa-task" onClick={() => open(day)}>
                            <span className="wa-box" aria-hidden="true" />
                            <span className="wa-text">{todo.text}</span>
                          </button>
                        </li>
                      ))}
                      {stats.tasks.length > 3 && <li className="wa-more">i jeszcze {stats.tasks.length - 3}</li>}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {wide && (
        <section className="sec sec-tight">
          <div className="week-scroll">
            <div className="week-grid">
              <div className="week-head">
                <span />
                {days.map(day => (
                  <button key={day} type="button" className={`week-day${day === today ? " today" : ""}${day === date ? " sel" : ""}`} onClick={() => open(day)}>
                    <span>{WEEKDAY_LETTERS[weekdayIndex(day)]}</span>
                    <b className="num">{Number(day.slice(8, 10))}</b>
                  </button>
                ))}
              </div>
              <TimeGrid dates={days} events={events} today={today} onPick={(event, occurrence) => setSheet({ event, date: event.date, time: event.time, occurrence })} onSlot={(slot, time) => setSheet({ date: slot, time })} />
            </div>
          </div>
          <p className="sec-foot">Puste miejsce w siatce dodaje wydarzenie o tej godzinie.</p>
        </section>
      )}

      {sheet && <EventSheet draft={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
