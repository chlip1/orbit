import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "@/design/Icon";
import { go } from "@/shell/useRoute";
import { useStore } from "@/store";
import { Avatar, SectionHead } from "@/ui";
import { accountLogin, storedSession } from "@/auth";
import type { AddKind } from "./AddSheet";
import { EventSheet, type EventDraft } from "./Calendar";
import { useJournal, type Goal } from "./data";
import { DayEvents } from "./DayEvents";
import { eventsOn } from "./features/calendar/eventOccurrences";
import { dayAgenda, habitTiles } from "./features/day/dayAgenda";
import { daySummary, notesOn } from "./features/day/dayPlan";
import { GoalSheet } from "./GoalSheet";
import { DayHabits, HABIT_HINT } from "./Habits";
import { HabitSheet } from "./HabitSheet";
import { Check, ItemRow, Nudge, RowsLoading } from "./Item";
import { NOTE_HINT, NoteRow } from "./Notes";
import { TaskSheet } from "./TaskSheet";
import { TaskList, useTasks } from "./Todos";
import { WeekStrip } from "./WeekStrip";
import { addDays, daysBetween, localTime, longDayLabel, minutesOf, weekStart } from "./lib/day";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const nowMinutes = () => minutesOf(localTime(new Date().toISOString()));

function useNow() {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowMinutes()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function DayOrbit({ moons }: { moons: boolean[] }) {
  const count = Math.max(moons.length, 1);
  const done = moons.filter(Boolean).length;
  return (
    <svg className="day-orbit" viewBox="0 0 120 120" aria-hidden="true">
      <circle className="orb-track" cx="60" cy="60" r="50" />
      <circle className="orb-prog" cx="60" cy="60" r="50" pathLength={100} style={{ strokeDasharray: `${(done / count) * 100} 100` }} />
      {moons.map((on, index) => {
        const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
        return <circle key={index} className={`orb-dot${on ? " on" : ""}`} cx={(60 + Math.cos(angle) * 50).toFixed(1)} cy={(60 + Math.sin(angle) * 50).toFixed(1)} r={moons.length > 8 ? 4.5 : 6} />;
      })}
    </svg>
  );
}

function Who() {
  const { me } = useStore();
  const login = accountLogin(storedSession());
  return (
    <a className="me-link" href="#/ty" aria-label="Ty: profil i ustawienia">
      <Avatar member={me ?? (login ? { id: login, name: login, photoKey: null, createdAt: "" } : undefined)} size={40} />
    </a>
  );
}

function titleOf(date: string, today: string) {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Dziś";
  if (diff === 1) return "Jutro";
  if (diff === -1) return "Wczoraj";
  return capital(longDayLabel(date).split(", ")[0]!);
}

function All({ href, label }: { href: string; label: string }) {
  return (
    <a className="link all" href={href} aria-label={label}>
      Wszystkie
      <Icon name="right" />
    </a>
  );
}

type Editing = { kind: "habit" | "todo" | "goal"; id: string } | { kind: "event"; draft: EventDraft } | null;

export function DayScreen({ date, today, onDate, onPalette, onAdd }: { date: string; today: string; onDate: (date: string) => void; onPalette: () => void; onAdd: (kind: AddKind) => void }) {
  const { todos, habits, log, events, notes, goals, loading, patchGoal } = useJournal();
  const [editing, setEditing] = useState<Editing>(null);
  const tasks = useTasks();
  const now = useNow();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.metaKey || event.ctrlKey || event.altKey || document.body.classList.contains("locked")) return;
      if (event.key === "ArrowLeft") onDate(addDays(date, -1));
      if (event.key === "ArrowRight") onDate(addDays(date, 1));
      if (event.key === "t") onDate(today);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [date, today, onDate]);

  const agenda = useMemo(() => dayAgenda({ events, todos: tasks.shown, date, today, now }), [events, tasks.shown, date, today, now]);
  const tiles = useMemo(() => habitTiles(habits, log, date, today), [habits, log, date, today]);
  const dayNotes = useMemo(() => notesOn(notes, date), [notes, date]);
  const planned = useCallback((day: string) => todos.some(todo => !todo.done && todo.plannedFor === day) || eventsOn(events, day).length > 0, [todos, events]);
  const weekGoals = goals.filter(goal => goal.week === weekStart(date));
  const isToday = date === today;
  const past = date < today;
  const activeHabits = habits.some(habit => !habit.archivedFrom || habit.archivedFrom > today);
  const habitsDone = tiles.filter(tile => tile.done).length;
  const open = agenda.open.filter(todo => !tasks.actual(todo).done).length;
  const fresh = habits.length + todos.length + events.length + goals.length + notes.length === 0;
  const summary = fresh
    ? "Zacznij od jednej rzeczy poniżej"
    : daySummary({ when: past ? "past" : isToday ? "today" : "future", habitsDue: tiles.length, habitsDone, open, closed: agenda.done.length, events: agenda.timed.length });

  const habit = editing?.kind === "habit" ? habits.find(item => item.id === editing.id) : undefined;
  const todo = editing?.kind === "todo" ? todos.find(item => item.id === editing.id) : undefined;
  const goal = editing?.kind === "goal" ? goals.find(item => item.id === editing.id) : undefined;
  const close = () => setEditing(null);

  return (
    <div className="page page-wide day">
      <header className="page-head day-head">
        <div className="head-row">
          <button type="button" className="date-pick" onClick={() => go("#/dzien/plan")} aria-label={`${capital(longDayLabel(date))}. Otwórz kalendarz miesiąca`}>
            <Icon name="calendar" />
            <span>{isToday ? longDayLabel(date) : longDayLabel(date).split(", ")[1]}</span>
            <Icon name="down" />
          </button>
          <span className="head-tools">
            {!isToday && (
              <button type="button" className="btn small" onClick={() => onDate(today)} aria-label="Wróć do dzisiejszego dnia">
                <Icon name="undo" /> Dziś
              </button>
            )}
            <button type="button" className="btn icon-only" onClick={onPalette} aria-label="Szukaj">
              <Icon name="search" />
            </button>
            <Who />
          </span>
        </div>

        <div className="day-hero" key={date}>
          <div className="day-title">
            <h1>{titleOf(date, today)}</h1>
            <p className="day-sum">{loading ? <i className="sk w70" /> : summary}</p>
          </div>
          {date <= today && tiles.length > 0 && (
            <div className="orbit-fig" role="img" aria-label={`Nawyki: ${habitsDone} z ${tiles.length}`}>
              <DayOrbit moons={tiles.map(tile => tile.done)} />
              <span className="orbit-n" aria-hidden="true">
                <b className="num">{habitsDone}</b>
                <small className="num">/{tiles.length}</small>
              </span>
            </div>
          )}
        </div>
        <WeekStrip date={date} today={today} onDate={onDate} planned={planned} />
      </header>

      <div className="day-cols">
        <div className="today-main">
          <section className="sec" aria-labelledby="sec-habits">
            <SectionHead title="Nawyki" id="sec-habits">
              {habits.length > 0 && <All href="#/dzien/nawyki" label="Wszystkie nawyki" />}
            </SectionHead>
            {loading ? (
              <RowsLoading count={3} />
            ) : tiles.length > 0 ? (
              <DayHabits tiles={tiles} date={date} onOpen={item => setEditing({ kind: "habit", id: item.id })} />
            ) : activeHabits ? (
              <p className="calm">{past ? "Tego dnia nie było nawyków." : "Tego dnia masz wolne od nawyków."}</p>
            ) : (
              <Nudge icon="habit" title="Zacznij od jednego nawyku" action="Dodaj nawyk" onAction={() => onAdd("habit")}>
                {HABIT_HINT}
              </Nudge>
            )}
          </section>

          <section className="sec" aria-labelledby="sec-todos">
            <SectionHead title="Zadania" id="sec-todos">
              {todos.length > 0 && <All href="#/dzien/zadania" label="Wszystkie zadania" />}
            </SectionHead>
            {loading ? (
              <RowsLoading count={3} />
            ) : agenda.open.length + agenda.done.length > 0 ? (
              <TaskList key={date} open={agenda.open} done={agenda.done} date={date} today={today} tasks={tasks} onOpen={item => setEditing({ kind: "todo", id: item.id })} />
            ) : past ? (
              <p className="calm">Tego dnia nie było zadań.</p>
            ) : (
              <Nudge icon="task" title={isToday ? "Na dziś nic nie czeka" : "Nic nie zaplanowane"} action="Dodaj zadanie" onAction={() => onAdd("todo")}>
                {todos.length === 0 ? "Wpisz, co masz do zrobienia, i odhacz, gdy gotowe." : undefined}
              </Nudge>
            )}
          </section>
        </div>

        <div className="today-side">
          <section className="sec" aria-labelledby="sec-notes">
            <SectionHead title="Notatki" id="sec-notes">
              {notes.length > 0 && <All href="#/dzien/notatki" label="Wszystkie notatki" />}
            </SectionHead>
            {loading ? (
              <RowsLoading count={1} />
            ) : dayNotes.length > 0 ? (
              <ul className="list items">
                {dayNotes.map(note => (
                  <NoteRow key={note.id} note={note} stamp={localTime(note.createdAt)} />
                ))}
              </ul>
            ) : (
              <Nudge icon="note" title={isToday ? "Dziś jeszcze bez notatek" : "Bez notatek z tego dnia"} action="Nowa notatka" onAction={() => onAdd("note")}>
                {notes.length === 0 ? NOTE_HINT : undefined}
              </Nudge>
            )}
          </section>

          {!loading && agenda.timed.length > 0 && (
            <section className="sec" aria-labelledby="sec-events">
              <SectionHead title="Wydarzenia" id="sec-events">
                <a className="link all" href="#/dzien/plan">
                  Kalendarz
                  <Icon name="right" />
                </a>
              </SectionHead>
              <DayEvents agenda={agenda} date={date} today={today} now={now} onPick={draft => setEditing({ kind: "event", draft })} />
            </section>
          )}

          {!loading && weekGoals.length > 0 && (
            <section className="sec" aria-labelledby="sec-goals">
              <SectionHead title="Cele tygodnia" id="sec-goals" />
              <ul className="list items">
                {weekGoals.map((item: Goal) => (
                  <ItemRow
                    key={item.id}
                    title={item.text}
                    done={item.done}
                    openLabel={`Edytuj cel: ${item.text}`}
                    onOpen={() => setEditing({ kind: "goal", id: item.id })}
                    check={<Check done={item.done} shape="square" label={`${item.text}: ${item.done ? "osiągnięty, odznacz" : "odhacz"}`} onClick={() => patchGoal(item.id, { done: !item.done })} />}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {habit && <HabitSheet key={habit.id} habit={habit} today={today} onClose={close} />}
      {todo && <TaskSheet key={todo.id} todo={todo} today={today} onClose={close} />}
      {goal && <GoalSheet key={goal.id} goal={goal} date={date} onClose={close} />}
      {editing?.kind === "event" && <EventSheet draft={editing.draft} onClose={close} />}
    </div>
  );
}
