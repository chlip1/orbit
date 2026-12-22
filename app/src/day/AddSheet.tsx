import { useState } from "react";
import { Icon, type IconName } from "@/design/Icon";
import { Sheet } from "@/ui";
import { EventSheet, defaultTime } from "./Calendar";
import { GoalSheet } from "./GoalSheet";
import { HabitSheet } from "./HabitSheet";
import { TaskSheet } from "./TaskSheet";

export type AddKind = "todo" | "habit" | "note" | "event" | "goal";

export const ADD_LABEL: Record<AddKind, string> = { todo: "Dodaj zadanie", habit: "Dodaj nawyk", note: "Nowa notatka", event: "Dodaj wydarzenie", goal: "Dodaj cel" };

export const ADD_KINDS: readonly { kind: AddKind; icon: IconName; label: string; hint: string }[] = [
  { kind: "todo", icon: "task", label: "Zadanie", hint: "do zrobienia raz, na dziś albo na później" },
  { kind: "habit", icon: "habit", label: "Nawyk", hint: "coś, co powtarzasz i odhaczasz co dzień" },
  { kind: "note", icon: "note", label: "Notatka", hint: "myśl, lista, cokolwiek do zapamiętania" },
  { kind: "event", icon: "calendar", label: "Wydarzenie", hint: "spotkanie albo plan o konkretnej godzinie" },
  { kind: "goal", icon: "target", label: "Cel tygodnia", hint: "jedna ważna rzecz na ten tydzień" },
];

export function AddSheet({ kind: initial, date, today, onNote, onClose }: { kind: AddKind | null; date: string; today: string; onNote: () => void; onClose: () => void }) {
  const [kind, setKind] = useState(initial);
  const still = initial === null;
  const day = date < today ? today : date;
  if (kind === "todo") return <TaskSheet plannedFor={day} today={today} still={still} onClose={onClose} />;
  if (kind === "habit") return <HabitSheet today={today} still={still} onClose={onClose} />;
  if (kind === "event") return <EventSheet draft={{ date, time: defaultTime(date, today) }} still={still} onClose={onClose} />;
  if (kind === "goal") return <GoalSheet date={day} still={still} onClose={onClose} />;
  return (
    <Sheet onClose={onClose} title="Co dodać?" closeLabel="Anuluj">
      <ul className="kinds">
        {ADD_KINDS.map(option => (
          <li key={option.kind}>
            <button type="button" className="kind" onClick={() => (option.kind === "note" ? onNote() : setKind(option.kind))}>
              <span className="nudge-icon" aria-hidden="true">
                <Icon name={option.icon} />
              </span>
              <span className="item-text">
                <span className="item-title">{option.label}</span>
                <small className="item-meta">{option.hint}</small>
              </span>
              <Icon name="right" />
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
