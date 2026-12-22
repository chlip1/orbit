import type { DayView } from "@/routes";
import { Sheet } from "@/ui";
import { QuickAdd } from "./QuickAdd";

export type AddKind = "todo" | "habit" | "note" | "event" | "goal";

const FOR_VIEW: Record<DayView, AddKind> = { today: "todo", todos: "todo", habits: "habit", notes: "note", plan: "event" };

export const addKindFor = (view: DayView): AddKind => FOR_VIEW[view];

export const ADD_LABEL: Record<AddKind, string> = { todo: "Dodaj zadanie", habit: "Dodaj nawyk", note: "Dodaj wpis", event: "Dodaj wydarzenie", goal: "Dodaj cel" };

export function AddSheet({ initial, date, today, onClose }: { initial: AddKind; date: string; today: string; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} title="Co dodać?" closeLabel="Anuluj">
      <QuickAdd date={date} today={today} fallback={initial} autoFocus onDone={onClose} />
    </Sheet>
  );
}
