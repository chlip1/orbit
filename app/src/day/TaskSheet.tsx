import { useId, useState } from "react";
import { Icon } from "@/design/Icon";
import { Sheet, useToast } from "@/ui";
import { useJournal, type Repeat, type Todo } from "./data";
import { Choice, GrowingText, WhenField } from "./Fields";
import { whenLabel } from "./features/tasks/taskGroups";
import { useUndo } from "./useUndo";

const REPEATS: readonly (readonly [Repeat | null, string])[] = [
  [null, "Nie"],
  ["daily", "Codziennie"],
  ["weekly", "Co tydzień"],
  ["monthly", "Co miesiąc"],
];

export function TaskSheet({ todo, plannedFor: initialDay, today, still, onClose }: { todo?: Todo; plannedFor?: string; today: string; still?: boolean; onClose: () => void }) {
  const { addTodo, patchTodo, removeTodo } = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  const formId = useId();
  const [text, setText] = useState(todo?.text ?? "");
  const [plannedFor, setPlannedFor] = useState<string | null>(todo ? (todo.plannedFor ?? null) : (initialDay ?? today));
  const [repeat, setRepeat] = useState<Repeat | null>(todo?.repeat ?? null);
  const value = text.trim();

  const save = () => {
    if (!value) return;
    if (todo) {
      const before = { text: todo.text, plannedFor: todo.plannedFor ?? null, repeat: todo.repeat ?? null };
      const changes = { ...(value !== before.text && { text: value }), ...(plannedFor !== before.plannedFor && { plannedFor }), ...(repeat !== before.repeat && { repeat }) };
      if (Object.keys(changes).length > 0) {
        patchTodo(todo.id, changes);
        if (plannedFor !== before.plannedFor) undoable(`Przeniesione: ${whenLabel(plannedFor, today)}`, () => patchTodo(todo.id, { plannedFor: before.plannedFor }));
        else toast("Zapisane");
      }
    } else void addTodo({ text: value, ...(plannedFor && { plannedFor }), ...(repeat && { repeat }) }).then(created => created && toast(`Dodane zadanie, ${whenLabel(plannedFor, today)}`));
    onClose();
  };

  const remove = () => {
    if (!todo) return;
    undoable("Zadanie usunięte", removeTodo(todo.id));
    onClose();
  };

  return (
    <Sheet
      onClose={onClose}
      onDismiss={todo ? (value ? save : onClose) : () => !value && onClose()}
      still={still}
      title={todo ? "Zadanie" : "Nowe zadanie"}
      closeLabel="Anuluj"
      footer={
        <div className="actions">
          {todo && (
            <button type="button" className="btn danger" onClick={remove}>
              <Icon name="trash" />
              Usuń
            </button>
          )}
          <button type="submit" form={formId} className="btn primary" disabled={!value}>
            {todo ? "Zapisz" : "Dodaj zadanie"}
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
        <GrowingText label="Co trzeba zrobić?" placeholder="Co trzeba zrobić?" value={text} onChange={setText} onSubmit={save} autoFocus={!todo} />
        <WhenField value={plannedFor} today={today} onChange={setPlannedFor} />
        <div className="field" role="group" aria-label="Powtarzaj">
          <span>Powtarzaj</span>
          <div className="choices">
            {REPEATS.map(([key, label]) => (
              <Choice key={label} on={repeat === key} onClick={() => setRepeat(key)}>
                {label}
              </Choice>
            ))}
          </div>
        </div>
      </form>
    </Sheet>
  );
}
