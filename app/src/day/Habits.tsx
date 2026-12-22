import { useState } from "react";
import { Icon } from "@/design/Icon";
import { BackLink, SectionHead } from "@/ui";
import { useJournal, type Habit, type HabitLog } from "./data";
import { ConfirmSheet } from "./Confirm";
import {
  DAY_PRESETS,
  WEEKDAY_LETTERS,
  cadenceFromDays,
  cadenceLabel,
  consistency,
  daysLabel,
  daysOf,
  hasHistory,
  historyCells,
  historyEnd,
  sameDays,
  startDay,
} from "./features/habits/habitRhythm";
import { plural } from "./features/day/dayPlan";
import { addDays, dayLabel, shortLabel, weekdayIndex } from "./lib/day";

export function Check({ done, shape, label, onClick }: { done: boolean; shape: "circle" | "square"; label: string; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} className={`check check-${shape}${done ? " on" : ""}`} onClick={onClick}>
      <span>
        <Icon name="check" />
      </span>
    </button>
  );
}

function HabitForm({
  name: initialName,
  days: initialDays,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  name?: string;
  days?: number[];
  submitLabel: string;
  onSubmit: (name: string, days: number[]) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initialName ?? "");
  const [days, setDays] = useState<number[]>(initialDays ?? [0, 1, 2, 3, 4, 5, 6]);
  const ready = name.trim().length > 0 && days.length > 0;

  const submit = () => {
    if (!ready) return;
    onSubmit(name.trim(), days);
    if (!initialName) {
      setName("");
      setDays([0, 1, 2, 3, 4, 5, 6]);
    }
  };

  const toggle = (index: number) => setDays(current => (current.includes(index) ? current.filter(day => day !== index) : [...current, index].sort()));

  return (
    <form
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="field">
        <span>Nazwa</span>
        <input value={name} onChange={event => setName(event.target.value)} maxLength={80} />
      </label>
      <div className="field">
        <span>
          W które dni
          <em className="field-aside">{days.length === 0 ? "zaznacz co najmniej jeden" : daysLabel(days)}</em>
        </span>
        <div className="chips chips-wrap">
          {DAY_PRESETS.map(preset => {
            const on = sameDays(days, preset.days);
            return (
              <button key={preset.label} type="button" className={`chip${on ? " on" : ""}`} aria-pressed={on} onClick={() => setDays(on ? [] : [...preset.days])}>
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="weekdays">
          {WEEKDAY_LETTERS.map((letter, index) => (
            <button key={letter} type="button" className={`weekday${days.includes(index) ? " on" : ""}`} aria-pressed={days.includes(index)} onClick={() => toggle(index)}>
              {letter}
            </button>
          ))}
        </div>
      </div>
      <div className="actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Anuluj
          </button>
        )}
        <button type="submit" className="btn primary" disabled={!ready}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export function NewHabitForm({ onDone }: { onDone: () => void }) {
  const { addHabit } = useJournal();
  return (
    <HabitForm
      submitLabel="Dodaj nawyk"
      onSubmit={(name, days) => {
        addHabit({ name, ...cadenceFromDays(days) });
        onDone();
      }}
    />
  );
}

const HISTORY_DAYS = 28;

function HistoryRow({ habit, log, end, today }: { habit: Habit; log: HabitLog; end: string; today: string }) {
  const cells = historyCells(habit, log, end, HISTORY_DAYS);
  const due = cells.filter(cell => cell.due);
  const done = due.filter(cell => cell.done).length;
  const pad = cells[0] ? weekdayIndex(cells[0].date) : 0;
  return (
    <li className="history-row">
      <div className="history-head">
        <b>{habit.name}</b>
        <span className="num">{due.length === 0 ? "—" : `${done}/${due.length} · ${Math.round((done / due.length) * 100)}%`}</span>
      </div>
      <div className="history-grid" role="img" aria-label={`${habit.name}: ${done} z ${due.length} w ostatnich ${HISTORY_DAYS} dniach`}>
        {Array.from({ length: pad }, (_, index) => (
          <i key={`pad-${index}`} className="void" />
        ))}
        {cells.map(cell => (
          <i
            key={cell.date}
            className={[!cell.applicable ? "void" : cell.done ? "on" : cell.due ? "miss" : "off", cell.date === today ? "today" : ""].filter(Boolean).join(" ")}
            title={`${dayLabel(cell.date)}: ${!cell.applicable ? "nawyk wtedy nie obowiązywał" : cell.done ? "odhaczone" : cell.due ? "pominięte" : "dzień wolny"}`}
          />
        ))}
      </div>
    </li>
  );
}

export function HabitsScreen({ date, today }: { date: string; today: string }) {
  const { habits, log, patchHabit, removeHabit } = useJournal();
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Habit | null>(null);
  const active = habits.filter(habit => !habit.archivedFrom || habit.archivedFrom > today);
  const archived = habits.filter(habit => habit.archivedFrom && habit.archivedFrom <= today);
  const end = historyEnd(date, today);
  const rates = active.map(habit => consistency(habit, log, end, 30)).filter((rate): rate is number => rate !== null);
  const rate30 = rates.length ? Math.round(rates.reduce((sum, rate) => sum + rate, 0) / rates.length) : null;

  return (
    <div className="page">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Nawyki</h1>
        <p className="lead">
          {active.length === 0
            ? null
            : `${plural(active.length, "aktywny", "aktywne", "aktywnych")}${rate30 !== null ? ` · ${rate30}% odhaczonych w 30 dni` : ""}`}
        </p>
      </header>

      <section className="sec">
        <SectionHead title={`Twoje nawyki · ${active.length}`}>
          {!adding && (
            <button type="button" className="link" onClick={() => setAdding(true)}>
              <Icon name="plus" /> Nowy
            </button>
          )}
        </SectionHead>
        {adding && (
          <div className="panel">
            <NewHabitForm onDone={() => setAdding(false)} />
          </div>
        )}
        <ul className="list">
          {active.length === 0 && <li className="list-empty">Nie masz jeszcze nawyków.</li>}
          {active.map(habit =>
            editing === habit.id ? (
              <li key={habit.id} className="list-row row-stack">
                <HabitForm
                  name={habit.name}
                  days={daysOf(habit, today)}
                  submitLabel="Zapisz"
                  onCancel={() => setEditing(null)}
                  onSubmit={(name, days) => {
                    patchHabit(habit.id, { name, ...cadenceFromDays(days) });
                    setEditing(null);
                  }}
                />
                <p className="hint">Zmiana dni obowiązuje od dziś; historia zostaje nietknięta.</p>
              </li>
            ) : (
              <li key={habit.id} className={`list-row todo${open === habit.id ? " open" : ""}`}>
                <button type="button" className="habit-manage" aria-expanded={open === habit.id} onClick={() => setOpen(current => (current === habit.id ? null : habit.id))}>
                  <span className="row-main">
                    <b className="row-title">{habit.name}</b>
                    <small>
                      {cadenceLabel(habit, today)} · od {dayLabel(startDay(habit))}
                      {habit.versions.length > 1 && ` · ${habit.versions.length} wersje rytmu`}
                    </small>
                  </span>
                  <Icon name={open === habit.id ? "up" : "down"} />
                </button>
                {open === habit.id && (
                  <div className="todo-tools tools-flush">
                    <button type="button" className="chip" onClick={() => setEditing(habit.id)}>
                      <Icon name="edit" /> Zmień
                    </button>
                    <button type="button" className="chip" title="Od dziś nie obowiązuje, historia zostaje" onClick={() => patchHabit(habit.id, { archivedFrom: today })}>
                      <Icon name="flag" /> Zakończ
                    </button>
                    <button type="button" className="chip chip-danger" onClick={() => setPendingDelete(habit)}>
                      <Icon name="trash" /> Usuń
                    </button>
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      </section>

      {active.length + archived.length > 0 && (
        <section className="sec">
          <SectionHead title="Ostatnie 4 tygodnie">
            <span className="sec-meta num">
              {shortLabel(addDays(end, -HISTORY_DAYS + 1))} – {shortLabel(end)}
            </span>
          </SectionHead>
          <ul className="list history">
            {[...active, ...archived].map(habit => (
              <HistoryRow key={habit.id} habit={habit} log={log} end={end} today={today} />
            ))}
          </ul>
          <p className="legend">
            <span>
              <i className="on" /> odhaczone
            </span>
            <span>
              <i className="miss" /> pominięte
            </span>
            <span>
              <i className="off" /> dzień wolny
            </span>
            <span>
              <i className="void" /> nie obowiązywał
            </span>
          </p>
        </section>
      )}

      {archived.length > 0 && (
        <section className="sec">
          <SectionHead title={`Zakończone · ${archived.length}`} />
          <ul className="list">
            {archived.map(habit => (
              <li key={habit.id} className="list-row">
                <span className="row-main">
                  <span className="muted">{habit.name}</span>
                  <small>do {dayLabel(habit.archivedFrom!)}</small>
                </span>
                <button type="button" className="btn small" onClick={() => patchHabit(habit.id, { restore: true })}>
                  Przywróć
                </button>
                <button type="button" className="btn icon-only" aria-label={`Usuń: ${habit.name}`} onClick={() => setPendingDelete(habit)}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
          <p className="sec-foot">Zakończone nawyki zostają w historii i statystykach okresu, w którym obowiązywały.</p>
        </section>
      )}

      {pendingDelete && (
        <ConfirmSheet
          title="Usunąć nawyk?"
          message={
            hasHistory(log, pendingDelete.id)
              ? `„${pendingDelete.name}” ma zapisane odhaczenia. Usunięcie wymaże też całą jego historię i tego nie da się cofnąć. Jeśli chcesz tylko przestać go prowadzić, użyj „Zakończ”.`
              : `„${pendingDelete.name}” zostanie usunięty. Nie ma jeszcze żadnych odhaczeń, więc nic z historii nie przepadnie.`
          }
          confirmLabel={hasHistory(log, pendingDelete.id) ? "Usuń z historią" : "Usuń"}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            removeHabit(pendingDelete.id, hasHistory(log, pendingDelete.id));
            setPendingDelete(null);
          }}
        />
      )}
    </div>
  );
}
