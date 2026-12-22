import { useState } from "react";
import { Icon } from "@/design/Icon";
import { BackLink, SectionHead, useToast } from "@/ui";
import { useJournal, type Habit } from "./data";
import { habitTiles, type HabitTile } from "./features/day/dayAgenda";
import { plural } from "./features/day/dayPlan";
import { cadenceLabel, consistency } from "./features/habits/habitRhythm";
import { HabitHistory } from "./HabitHistory";
import { HabitSheet } from "./HabitSheet";
import { Check, ItemRow, Nudge, RowsLoading } from "./Item";
import { dayLabel } from "./lib/day";
import { useUndo } from "./useUndo";

export const HABIT_HINT = "Coś małego, co chcesz robić regularnie, na przykład 10 minut czytania.";

export const streakWord = (streak: number) => `${plural(streak, "dzień", "dni", "dni")} z rzędu`;

export function DayHabits({ tiles, date, onOpen }: { tiles: HabitTile[]; date: string; onOpen: (habit: Habit) => void }) {
  const { tickHabit } = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  return (
    <ul className="list items">
      {tiles.map(({ habit, done, streak, locked }) => (
        <ItemRow
          key={`${habit.id}-${date}`}
          title={habit.name}
          done={done}
          openLabel={`Edytuj nawyk: ${habit.name}`}
          onOpen={() => onOpen(habit)}
          meta={
            streak > 1 ? (
              <span className={`streak${streak >= 7 ? " hot" : ""}`}>
                <Icon name="flame" />
                {streakWord(streak)}
              </span>
            ) : (
              cadenceLabel(habit, date)
            )
          }
          check={
            <Check
              done={done}
              shape="circle"
              locked={locked}
              label={`${habit.name}: ${done ? "zrobione, odznacz" : "odhacz"}`}
              onClick={() => {
                if (locked) return toast("Ten nawyk odhaczysz dopiero tego dnia");
                tickHabit(date, habit.id, !done);
                if (!done) undoable(`Odhaczone: ${habit.name}`, () => tickHabit(date, habit.id, false));
              }}
            />
          }
        />
      ))}
    </ul>
  );
}

export function HabitsScreen({ today, onAdd }: { today: string; onAdd: () => void }) {
  const { habits, log, loading } = useJournal();
  const [editing, setEditing] = useState<string | null>(null);
  const active = habits.filter(habit => !habit.archivedFrom || habit.archivedFrom > today);
  const ended = habits.filter(habit => habit.archivedFrom && habit.archivedFrom <= today);
  const streaks = new Map(habitTiles(active, log, today, today).map(tile => [tile.habit.id, tile.streak]));
  const edited = habits.find(habit => habit.id === editing);

  return (
    <div className="page day">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Nawyki</h1>
        {active.length > 0 && <p className="lead">Dotknij nawyku, żeby go zmienić albo usunąć.</p>}
      </header>

      <section className="sec" aria-label="Twoje nawyki">
        {loading ? (
          <RowsLoading count={4} />
        ) : active.length === 0 ? (
          <Nudge icon="habit" title="Zacznij od jednego nawyku" action="Dodaj nawyk" onAction={onAdd}>
            {HABIT_HINT}
          </Nudge>
        ) : (
          <>
            <ul className="habit-cards">
              {active.map(habit => {
                const streak = streaks.get(habit.id) ?? 0;
                const rate = consistency(habit, log, today, 30);
                return (
                  <li key={habit.id}>
                    <button type="button" className="habit-card" onClick={() => setEditing(habit.id)} aria-label={`Edytuj nawyk: ${habit.name}`}>
                      <span className="habit-card-head">
                        <span className="item-text">
                          <span className="item-title">{habit.name}</span>
                          <small className="item-meta">{[cadenceLabel(habit, today), streak > 1 && streakWord(streak), rate !== null && `${rate}% w 30 dni`].filter(Boolean).join(" · ")}</small>
                        </span>
                        <Icon name="right" />
                      </span>
                      <HabitHistory habit={habit} log={log} today={today} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="legend">
              <span>
                <i className="on" /> zrobione
              </span>
              <span>
                <i className="miss" /> pominięte
              </span>
              <span>
                <i className="off" /> dzień wolny
              </span>
            </p>
          </>
        )}
      </section>

      {ended.length > 0 && (
        <section className="sec" aria-labelledby="sec-ended">
          <SectionHead title="Zakończone" id="sec-ended" />
          <ul className="list items">
            {ended.map(habit => (
              <ItemRow key={habit.id} title={habit.name} meta={`do ${dayLabel(habit.archivedFrom!)}`} openLabel={`Otwórz zakończony nawyk: ${habit.name}`} onOpen={() => setEditing(habit.id)} />
            ))}
          </ul>
        </section>
      )}

      {edited && <HabitSheet key={edited.id} habit={edited} today={today} onClose={() => setEditing(null)} />}
    </div>
  );
}
