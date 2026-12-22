import { useId, useState } from "react";
import { Icon } from "@/design/Icon";
import { Sheet, useToast } from "@/ui";
import { useJournal, type Goal } from "./data";
import { GrowingText } from "./Fields";
import { weekLabel, weekStart } from "./lib/day";
import { useUndo } from "./useUndo";

export function GoalSheet({ goal, date, still, onClose }: { goal?: Goal; date: string; still?: boolean; onClose: () => void }) {
  const { addGoal, patchGoal, removeGoal } = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  const formId = useId();
  const [text, setText] = useState(goal?.text ?? "");
  const value = text.trim();
  const week = goal?.week ?? weekStart(date);

  const save = () => {
    if (!value) return;
    if (!goal) void addGoal(week, value).then(created => created && toast("Dodany cel tygodnia"));
    else if (value !== goal.text) {
      patchGoal(goal.id, { text: value });
      toast("Zapisane");
    }
    onClose();
  };

  return (
    <Sheet
      onClose={onClose}
      onDismiss={goal ? (value ? save : onClose) : () => !value && onClose()}
      still={still}
      title={goal ? "Cel tygodnia" : "Nowy cel tygodnia"}
      closeLabel="Anuluj"
      footer={
        <div className="actions">
          {goal && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                undoable("Cel usunięty", removeGoal(goal.id));
                onClose();
              }}
            >
              <Icon name="trash" />
              Usuń
            </button>
          )}
          <button type="submit" form={formId} className="btn primary" disabled={!value}>
            {goal ? "Zapisz" : "Dodaj cel"}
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
        <GrowingText label="Co ma się udać w tym tygodniu?" placeholder="Co ma się udać w tym tygodniu?" value={text} onChange={setText} onSubmit={save} autoFocus={!goal} />
        <p className="hint">Tydzień {weekLabel(week)}</p>
      </form>
    </Sheet>
  );
}
