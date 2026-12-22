import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/design/Icon";
import { Mark } from "@/design/Mark";
import { go } from "@/shell/useRoute";
import type { DayView } from "@/routes";
import { useStore } from "@/store";
import { Avatar, Row, SectionHead } from "@/ui";
import { accountLogin, storedSession } from "@/auth";
import type { AddKind } from "./AddSheet";
import { CalendarScreen, EventSheet, type EventDraft } from "./Calendar";
import { useJournal } from "./data";
import { DayList, HabitTiles, UpNextCard } from "./DayList";
import { dayAgenda, habitTiles } from "./features/day/dayAgenda";
import { daySummary, plural } from "./features/day/dayPlan";
import { WeekGoals } from "./Goals";
import { NotesScreen } from "./Notes";
import { QuickAdd } from "./QuickAdd";
import { addDays, daysBetween, localTime, longDayLabel, minutesOf, weekStart } from "./lib/day";

export { HabitsScreen } from "./Habits";
export { TodosScreen } from "./Todos";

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

const SHORT_WEEKDAY: Record<string, string> = { poniedziałek: "pn", wtorek: "wt", środa: "śr", czwartek: "cz", piątek: "pt", sobota: "sb", niedziela: "nd" };

function shortDayLabel(date: string) {
  const [weekday = "", rest = ""] = longDayLabel(date).split(", ");
  return `${SHORT_WEEKDAY[weekday] ?? weekday} ${rest}`;
}

function titleOf(date: string, today: string) {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Dziś";
  if (diff === 1) return "Jutro";
  if (diff === -1) return "Wczoraj";
  return capital(longDayLabel(date).split(", ")[0]!);
}

export function DayScreen({
  view,
  date,
  today,
  onDate,
  onPalette,
}: {
  view: DayView;
  date: string;
  today: string;
  onDate: (date: string) => void;
  onPalette: () => void;
  onAdd: (kind: AddKind) => void;
}) {
  if (view === "plan") return <CalendarScreen date={date} today={today} onDate={onDate} />;
  if (view === "notes") return <NotesScreen date={date} today={today} />;
  return <TodayScreen date={date} today={today} onDate={onDate} onPalette={onPalette} />;
}

function TodayScreen({ date, today, onDate, onPalette }: { date: string; today: string; onDate: (date: string) => void; onPalette: () => void }) {
  const { todos, habits, log, events, notes, goals, loading, toggleHabit } = useJournal();
  const [sheet, setSheet] = useState<EventDraft | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const now = useNow();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (document.body.classList.contains("locked")) return;
      if (event.key === "ArrowLeft") onDate(addDays(date, -1));
      if (event.key === "ArrowRight") onDate(addDays(date, 1));
      if (event.key === "t") onDate(today);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [date, today, onDate]);

  const agenda = useMemo(() => dayAgenda({ events, todos, date, today, now }), [events, todos, date, today, now]);
  const tiles = useMemo(() => (date > today ? [] : habitTiles(habits, log, date, today)), [habits, log, date, today]);
  const weekGoals = goals.filter(goal => goal.week === weekStart(date));
  const isToday = date === today;
  const fresh = !loading && habits.length === 0 && todos.length === 0 && events.length === 0 && goals.length === 0 && notes.length === 0;
  const habitsDone = tiles.filter(tile => tile.done).length;
  const summary = fresh
    ? null
    : daySummary({
        when: date < today ? "past" : isToday ? "today" : "future",
        habitsDue: tiles.length,
        habitsDone,
        open: agenda.open.length,
        closed: agenda.done.length,
        events: agenda.timed.length,
      });

  const notesOfDay = notes.filter(note => note.day === date).length;
  const later = todos.filter(todo => !todo.done && (!todo.plannedFor || todo.plannedFor > today)).length;
  const activeHabits = habits.filter(habit => !habit.archivedFrom || habit.archivedFrom > today).length;

  return (
    <div className="page page-wide day">
      <header
        className="page-head day-head"
        onTouchStart={event => (swipe.current = { x: event.touches[0]!.clientX, y: event.touches[0]!.clientY })}
        onTouchEnd={event => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dx = event.changedTouches[0]!.clientX - start.x;
          const dy = event.changedTouches[0]!.clientY - start.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) onDate(addDays(date, dx < 0 ? 1 : -1));
        }}
      >
        <div className="head-row">
          <button type="button" className="date-pick" onClick={() => go("#/dzien/plan")} aria-label={`${capital(longDayLabel(date))}. Otwórz kalendarz tygodnia i miesiąca`}>
            <Icon name="calendar" />
            <span>{isToday ? longDayLabel(date) : shortDayLabel(date)}</span>
            <Icon name="down" />
          </button>
          <span className="head-tools">
            {!isToday && (
              <button type="button" className="btn small" onClick={() => onDate(today)} aria-label="Wróć do dzisiejszego dnia">
                <Icon name="undo" /> Dziś
              </button>
            )}
            <Who />
          </span>
        </div>

        <div className="day-hero" key={date}>
          <div className="day-title">
            <h1>{titleOf(date, today)}</h1>
            {(loading || summary) && <p className="day-sum">{loading ? <i className="sk w70" /> : summary}</p>}
          </div>
          {tiles.length > 0 && (
            <div className="orbit-fig" role="img" aria-label={`Nawyki: ${habitsDone} z ${tiles.length}`}>
              <DayOrbit moons={tiles.map(tile => tile.done)} />
              <span className="orbit-n" aria-hidden="true">
                <b className="num">{habitsDone}</b>
                <small className="num">/{tiles.length}</small>
              </span>
            </div>
          )}
        </div>
      </header>

      <div className="today">
        <div className="today-main">
          {fresh ? (
            <section className="day-fresh" aria-labelledby="day-fresh-title">
              <Mark variant="empty" size={112} />
              <h2 id="day-fresh-title">Czysta karta</h2>
              <QuickAdd date={date} today={today} />
            </section>
          ) : (
            <QuickAdd date={date} today={today} />
          )}

          {agenda.upNext && <UpNextCard upNext={agenda.upNext} date={date} onPick={setSheet} />}

          {((loading && date <= today) || tiles.length > 0) && (
            <section className="sec" aria-labelledby="sec-habits">
              <SectionHead title="Nawyki" id="sec-habits" />
              {loading ? (
                <ul className="habit-grid" aria-busy="true">
                  {[1, 2, 3, 4].map(key => (
                    <li key={key} className="habit-tile sk-tile">
                      <i className="sk sk-dot" />
                      <i className="sk w60" />
                    </li>
                  ))}
                </ul>
              ) : (
                <HabitTiles tiles={tiles} date={date} onToggle={habitId => toggleHabit(date, habitId)} />
              )}
            </section>
          )}
        </div>

        <div className="today-side">
          {!fresh && (
            <section className="sec" aria-labelledby="sec-plan">
              <SectionHead title="Plan dnia" id="sec-plan" />
              <DayList agenda={agenda} date={date} today={today} now={now} loading={loading} onPick={setSheet} />
            </section>
          )}

          {weekGoals.length > 0 && (
            <section className="sec" aria-labelledby="sec-goals">
              <SectionHead title="Ten tydzień" id="sec-goals">
                <span className="sec-meta num">
                  {weekGoals.filter(goal => goal.done).length}/{weekGoals.length}
                </span>
              </SectionHead>
              <WeekGoals date={date} />
            </section>
          )}

          {!fresh && !loading && (
          <section className="sec" aria-labelledby="sec-more">
            <SectionHead title="Więcej" id="sec-more" />
            <div className="rows">
              <Row icon="note" label="Notatki" hint={notesOfDay > 0 ? `${notesOfDay} z tego dnia · ${notes.length} razem` : notes.length > 0 ? `${notes.length} razem` : "jeszcze żadnej"} href="#/dzien/notatki" />
              <Row icon="task" label="Wszystkie zadania" hint={later > 0 ? `${later} na później i bez dnia` : "nic nie czeka na później"} href="#/dzien/zadania" />
              <Row icon="habit" label="Nawyki i historia" hint={activeHabits > 0 ? plural(activeHabits, "aktywny", "aktywne", "aktywnych") : "jeszcze żadnego"} href="#/dzien/nawyki" />
              <Row icon="search" label="Szukaj" hint="w zadaniach, kalendarzu i notatkach" onClick={onPalette} />
            </div>
          </section>
          )}
        </div>
      </div>

      {sheet && <EventSheet draft={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}
