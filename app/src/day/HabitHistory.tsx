import type { Habit, HabitLog } from "./data";
import { historyCells } from "./features/habits/habitRhythm";
import { addDays, dayLabel, daysBetween, weekStart } from "./lib/day";

const WEEKS = 4;

export function HabitHistory({ habit, log, today }: { habit: Habit; log: HabitLog; today: string }) {
  const first = addDays(weekStart(today), -7 * (WEEKS - 1));
  const cells = historyCells(habit, log, today, daysBetween(first, today) + 1);
  const due = cells.filter(cell => cell.due);
  const done = due.filter(cell => cell.done).length;
  return (
    <div className="history-grid" role="img" aria-label={`${habit.name}: ${done} z ${due.length} dni w ostatnich ${WEEKS} tygodniach`}>
      {cells.map(cell => (
        <i
          key={cell.date}
          className={[!cell.applicable ? "void" : cell.done ? "on" : cell.due ? "miss" : "off", cell.date === today ? "today" : ""].filter(Boolean).join(" ")}
          title={`${dayLabel(cell.date)}: ${!cell.applicable ? "nawyku wtedy nie było" : cell.done ? "zrobione" : cell.due ? "pominięte" : "dzień wolny"}`}
        />
      ))}
    </div>
  );
}
