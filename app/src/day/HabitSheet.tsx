import { useId, useState } from "react";
import { Icon } from "@/design/Icon";
import { Sheet, useToast } from "@/ui";
import { ConfirmSheet } from "./Confirm";
import { useJournal, type Habit } from "./data";
import { DaysField, GrowingText } from "./Fields";
import { cadenceFromDays, daysOf, hasHistory, sameDays } from "./features/habits/habitRhythm";
import { HabitHistory } from "./HabitHistory";
import { dayLabel } from "./lib/day";
import { useUndo } from "./useUndo";

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export function HabitSheet({ habit, today, still, onClose }: { habit?: Habit; today: string; still?: boolean; onClose: () => void }) {
  const { log, addHabit, patchHabit, removeHabit } = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  const formId = useId();
  const initialDays = habit ? daysOf(habit, today) : EVERY_DAY;
  const [name, setName] = useState(habit?.name ?? "");
  const [days, setDays] = useState(initialDays);
  const [confirming, setConfirming] = useState(false);
  const value = name.trim();
  const ready = value.length > 0 && days.length > 0;
  const ended = Boolean(habit?.archivedFrom && habit.archivedFrom <= today);
  const recorded = habit ? hasHistory(log, habit.id) : false;

  const save = () => {
    if (!ready) return;
    if (habit) {
      const changes = { ...(value !== habit.name && { name: value }), ...(!sameDays(days, initialDays) && cadenceFromDays(days)) };
      if (Object.keys(changes).length > 0) {
        patchHabit(habit.id, changes);
        toast("Zapisane");
      }
    } else void addHabit({ name: value, ...cadenceFromDays(days) }).then(created => created && toast("Dodany nawyk"));
    onClose();
  };

  const remove = () => {
    if (!habit) return;
    undoable("Nawyk usunięty", removeHabit(habit.id, recorded));
    onClose();
  };

  const end = () => {
    if (!habit) return;
    patchHabit(habit.id, { archivedFrom: today });
    undoable("Nawyk zakończony", () => patchHabit(habit.id, { restore: true }));
    onClose();
  };

  if (habit && confirming)
    return (
      <ConfirmSheet
        title="Usunąć nawyk?"
        message={`„${habit.name}” zniknie razem z całą historią odhaczeń. Jeśli chcesz tylko przestać go prowadzić, wybierz „Zakończ nawyk”, wtedy historia zostanie.`}
        confirmLabel="Usuń z historią"
        onCancel={() => setConfirming(false)}
        onConfirm={remove}
      />
    );

  return (
    <Sheet
      onClose={onClose}
      onDismiss={habit ? (ready ? save : onClose) : () => !value && onClose()}
      still={still}
      title={habit ? "Nawyk" : "Nowy nawyk"}
      closeLabel="Anuluj"
      footer={
        <div className="actions">
          {habit && (
            <button type="button" className="btn danger" onClick={() => (recorded ? setConfirming(true) : remove())}>
              <Icon name="trash" />
              Usuń
            </button>
          )}
          <button type="submit" form={formId} className="btn primary" disabled={!ready}>
            {habit ? "Zapisz" : "Dodaj nawyk"}
          </button>
        </div>
      }
    >
      <form
        id={formId}
        className="stack item-form"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <GrowingText label="Jaki nawyk?" placeholder="Jaki nawyk?" value={name} onChange={setName} onSubmit={save} autoFocus={!habit} maxLength={Math.max(80, habit?.name.length ?? 0)} />
        <DaysField days={days} onChange={setDays} />
        {habit && (
          <div className="field">
            <span>Ostatnie 4 tygodnie</span>
            <HabitHistory habit={habit} log={log} today={today} />
          </div>
        )}
        {habit && (
          <div className="rows rows-inset">
            {ended ? (
              <button
                type="button"
                className="row"
                onClick={() => {
                  patchHabit(habit.id, { restore: true });
                  toast("Nawyk przywrócony");
                  onClose();
                }}
              >
                <Icon name="undo" />
                <span className="row-main">
                  <span>Przywróć nawyk</span>
                  <small>zakończony {dayLabel(habit.archivedFrom!)}</small>
                </span>
              </button>
            ) : (
              <button type="button" className="row" onClick={end}>
                <Icon name="flag" />
                <span className="row-main">
                  <span>Zakończ nawyk</span>
                  <small>zniknie od dziś, historia zostanie</small>
                </span>
              </button>
            )}
          </div>
        )}
      </form>
    </Sheet>
  );
}
