import { useMemo } from "react";
import { BackLink, Empty, SectionHead } from "@/ui";
import { useJournal } from "./data";
import { WEEKDAY_LETTERS, dayProgress, rangeRate } from "./features/habits/habitRhythm";
import { WorkoutsPage } from "./features/workouts";
import { addDays, daysBetween, isoDay, shortLabel, weekStart } from "./lib/day";
import { weekdayIndex } from "./lib/day";

const HOUR_FORMAT = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", hour: "2-digit", hour12: false });

const median = (values: number[]) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : Math.round(((sorted[middle - 1]! + sorted[middle]!) / 2) * 10) / 10;
};

function Tile({ value, label, hint, warn = false }: { value: string; label: string; hint?: string; warn?: boolean }) {
  return (
    <div className="tile">
      <small>{label}</small>
      <b className={`num${warn ? " warn" : ""}`}>{value}</b>
      {hint && <span>{hint}</span>}
    </div>
  );
}

function Bars({ data, max, unit = "" }: { data: { label: string; value: number; hint: string }[]; max: number; unit?: string }) {
  return (
    <div className="bars" role="img" aria-label={data.map(item => item.hint).join(", ")}>
      {data.map((item, index) => (
        <div key={`${item.label}-${index}`} className="bar" title={`${item.hint}${unit}`}>
          <span className="bar-track">
            <i style={{ height: `${max > 0 ? Math.max(2, (item.value / max) * 100) : 2}%`, opacity: item.value === 0 ? 0.25 : 1 }} />
          </span>
          <small className="num">{item.label}</small>
        </div>
      ))}
    </div>
  );
}

export function StatsScreen({ today }: { today: string }) {
  const { todos, habits, log, notes, loading } = useJournal();
  const done = useMemo(() => todos.filter(todo => todo.done && todo.doneAt), [todos]);

  const plan = useMemo(() => {
    let planned = 0;
    let delivered = 0;
    for (let index = 27; index >= 1; index--) {
      const day = addDays(today, -index);
      const forDay = todos.filter(todo => todo.plannedFor === day);
      planned += forDay.length;
      delivered += forDay.filter(todo => todo.done && todo.doneAt && isoDay(new Date(todo.doneAt)) === day).length;
    }
    return { planned, delivered, rate: planned > 0 ? Math.round((delivered / planned) * 100) : null };
  }, [todos, today]);

  const cycle = useMemo(() => median(done.map(todo => Math.max(0, daysBetween(isoDay(new Date(todo.createdAt)), isoDay(new Date(todo.doneAt!)))))), [done]);

  const throughput = useMemo(
    () =>
      Array.from({ length: 8 }, (_, index) => weekStart(addDays(today, -7 * (7 - index)))).map(week => {
        const end = addDays(week, 6);
        const inWeek = (iso: string) => {
          const day = isoDay(new Date(iso));
          return day >= week && day <= end;
        };
        return { label: shortLabel(week), closed: done.filter(todo => inWeek(todo.doneAt!)).length, created: todos.filter(todo => inWeek(todo.createdAt)).length };
      }),
    [done, todos, today],
  );

  const overdue = todos.filter(todo => !todo.done && todo.plannedFor && todo.plannedFor < today).length;
  const backlogSize = todos.filter(todo => !todo.done && !todo.plannedFor).length;

  const hours = useMemo(() => {
    const buckets = new Array(24).fill(0) as number[];
    for (const todo of done) buckets[Number(HOUR_FORMAT.format(new Date(todo.doneAt!)))]! += 1;
    return buckets;
  }, [done]);

  const weekdays = useMemo(() => {
    const buckets = new Array(7).fill(0) as number[];
    for (const todo of done) buckets[weekdayIndex(isoDay(new Date(todo.doneAt!)))]! += 1;
    return buckets;
  }, [done]);

  const habitWeeks = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) => {
        const week = weekStart(addDays(today, -7 * (11 - index)));
        const { rate } = rangeRate(habits, log, week, addDays(week, 6));
        return { label: index % 3 === 0 ? shortLabel(week) : "", value: rate ?? 0, hint: `tydzień od ${shortLabel(week)}: ${rate ?? 0}%` };
      }),
    [habits, log, today],
  );

  const year = useMemo(() => {
    const start = addDays(weekStart(today), -7 * 51);
    return Array.from({ length: 52 * 7 }, (_, index) => {
      const day = addDays(start, index);
      const progress = dayProgress(habits, log, day);
      return { day, share: progress.due > 0 ? progress.done / progress.due : null };
    });
  }, [habits, log, today]);

  const habitRate30 = rangeRate(habits, log, addDays(today, -29), today).rate;
  const notes30 = notes.filter(note => note.day >= addDays(today, -29)).length;
  const bestHour = hours.indexOf(Math.max(...hours));
  const bestWeekday = weekdays.indexOf(Math.max(...weekdays));
  const throughputMax = Math.max(...throughput.flatMap(week => [week.created, week.closed]), 1);

  return (
    <div className="page">
      <BackLink href="#/ty" label="Ty" />
      <header className="page-head">
        <h1>Statystyki</h1>
      </header>

      {!loading && todos.length === 0 && habits.length === 0 ? (
        <Empty title="Jeszcze nic do policzenia" />
      ) : (
        <>
          <section className="sec tiles">
            <Tile value={plan.rate === null ? "—" : `${plan.rate}%`} label="Dowożenie planu" hint={`${plan.delivered} z ${plan.planned} w 27 dniach`} warn={plan.rate !== null && plan.rate < 50} />
            <Tile value={String(throughput.at(-1)?.closed ?? 0)} label="Zamknięte w tygodniu" hint="ostatnie 7 dni" />
            <Tile value={cycle === null ? "—" : `${cycle} dni`} label="Mediana czasu" hint="od dodania do zrobienia" />
            <Tile value={habitRate30 === null ? "—" : `${habitRate30}%`} label="Nawyki, 30 dni" />
            <Tile value={String(backlogSize)} label="Backlog" hint="bez daty" />
            <Tile value={String(overdue)} label="Zaległe" hint="plan minął" warn={overdue > 0} />
            <Tile value={String(notes30)} label="Wpisy, 30 dni" />
            <Tile value={done.length > 0 ? `${WEEKDAY_LETTERS[bestWeekday]} ${String(bestHour).padStart(2, "0")}:00` : "—"} label="Najlepszy moment" hint="wtedy domykasz najwięcej" />
          </section>

          <section className="sec">
            <SectionHead title="Bilans backlogu">
              <span className="sec-meta">8 tygodni</span>
            </SectionHead>
            <div className="panel chart">
              <div className="bars bars-pair" role="img" aria-label={throughput.map(week => `${week.label}: dodane ${week.created}, zamknięte ${week.closed}`).join("; ")}>
                {throughput.map(week => (
                  <div key={week.label} className="bar" title={`Tydzień od ${week.label}: dodane ${week.created}, zamknięte ${week.closed}`}>
                    <span className="bar-track">
                      <i className="s1" style={{ height: `${Math.max(2, (week.created / throughputMax) * 100)}%` }} />
                      <i className="s2" style={{ height: `${Math.max(2, (week.closed / throughputMax) * 100)}%` }} />
                    </span>
                    <small className="num">{week.label}</small>
                  </div>
                ))}
              </div>
              <p className="legend">
                <span>
                  <i className="s1" /> dodane
                </span>
                <span>
                  <i className="s2" /> zamknięte
                </span>
              </p>
              <p className="hint">Dodane szybciej niż zamknięte to rosnący backlog.</p>
            </div>
          </section>

          <section className="sec">
            <SectionHead title="Nawyki tydzień po tygodniu">
              <span className="sec-meta">12 tygodni, %</span>
            </SectionHead>
            <div className="panel chart">
              <Bars data={habitWeeks} max={100} />
            </div>
          </section>

          <section className="sec">
            <SectionHead title="Rok nawyków" />
            <div className="panel chart">
              <div className="year" role="img" aria-label="Rok nawyków: kolumna to tydzień, wiersz to dzień od poniedziałku">
                {year.map(cell => (
                  <i
                    key={cell.day}
                    title={`${cell.day}${cell.share === null ? ": brak nawyków" : `: ${Math.round(cell.share * 100)}%`}`}
                    style={cell.share ? { background: `color-mix(in srgb, var(--chart-1) ${Math.round(25 + cell.share * 75)}%, var(--bg-3))` } : undefined}
                  />
                ))}
              </div>
              <p className="hint">Kolumna to tydzień, wiersz to dzień. Mocniejszy kolor: więcej odhaczonych.</p>
            </div>
          </section>

          <section className="sec">
            <SectionHead title="Kiedy domykasz">
              <span className="sec-meta">godziny</span>
            </SectionHead>
            <div className="panel chart">
              <Bars data={hours.map((value, hour) => ({ label: hour % 6 === 0 ? String(hour).padStart(2, "0") : "", value, hint: `${String(hour).padStart(2, "0")}:00: ${value}` }))} max={Math.max(...hours, 1)} />
            </div>
          </section>

          <section className="sec">
            <SectionHead title="Kiedy domykasz">
              <span className="sec-meta">dni tygodnia</span>
            </SectionHead>
            <div className="panel chart">
              <Bars data={weekdays.map((value, index) => ({ label: WEEKDAY_LETTERS[index]!, value, hint: `${WEEKDAY_LETTERS[index]}: ${value}` }))} max={Math.max(...weekdays, 1)} />
            </div>
          </section>

          <p className="sec-foot">
            Dowożenie planu liczy się z aktualnych dat planowania: zadanie przeniesione na inny dzień liczy się do nowego dnia, więc wskaźnik jest lekko optymistyczny.
          </p>
        </>
      )}
    </div>
  );
}

export function WorkoutsScreen({ date, today, onDate }: { date: string; today: string; onDate: (date: string) => void }) {
  const { features, loading } = useJournal();
  if (!loading && !features.includes("workouts"))
    return (
      <div className="page">
        <BackLink href="#/ty" label="Ty" />
        <Empty title="Treningi są wyłączone">Dziennik treningów widzą konta z grupy workouts. Włącza go admin.</Empty>
      </div>
    );
  return <WorkoutsPage date={date} today={today} onDate={onDate} />;
}
