import { useState } from "react";
import { Icon } from "@/design/Icon";
import { useJournal } from "./data";
import { Check } from "./Habits";
import { weekStart } from "./lib/day";

/** Cele tygodnia: jedna do trzech rzeczy, które mają się stać w tym tygodniu. */
export function WeekGoals({ date, onAdd }: { date: string; onAdd?: () => void }) {
  const { goals, patchGoal, removeGoal } = useJournal();
  const week = weekStart(date);
  const weekGoals = goals.filter(goal => goal.week === week);
  const [open, setOpen] = useState<string | null>(null);

  if (weekGoals.length === 0)
    return (
      <div className="list">
        {onAdd ? (
          <button type="button" className="list-empty list-empty-action" onClick={onAdd}>
            Brak celu na ten tydzień. <span className="link">Dodaj cel</span>
          </button>
        ) : (
          <p className="list-empty">Brak celu na ten tydzień.</p>
        )}
      </div>
    );

  return (
    <ul className="list goals">
      {weekGoals.map(goal => (
        <li key={goal.id} className={`list-row todo${goal.done ? " done" : ""}`}>
          <div className="todo-line">
            <Check done={goal.done} shape="square" label={goal.done ? `Odznacz cel: ${goal.text}` : `Cel osiągnięty: ${goal.text}`} onClick={() => patchGoal(goal.id, { done: !goal.done })} />
            <button type="button" className="todo-text" aria-expanded={open === goal.id} onClick={() => setOpen(current => (current === goal.id ? null : goal.id))}>
              {goal.text}
            </button>
          </div>
          {open === goal.id && (
            <div className="todo-tools">
              <button type="button" className="chip chip-danger" onClick={() => removeGoal(goal.id)}>
                <Icon name="trash" /> Usuń cel
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
