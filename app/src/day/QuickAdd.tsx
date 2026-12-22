import { useId, useMemo, useRef, useState } from "react";
import { Icon, type IconName } from "@/design/Icon";
import { useToast } from "@/ui";
import { useJournal } from "./data";
import { KIND_LABEL, captureAction, describeCapture, parseCapture, type CaptureKind, type Literal } from "./features/capture/parseCapture";
import { localTime } from "./lib/day";

const KINDS: readonly CaptureKind[] = ["todo", "event", "habit", "note", "goal"];
const SHORT: Record<CaptureKind, string> = { todo: "Zadanie", event: "Wydarzenie", habit: "Nawyk", note: "Notatka", goal: "Cel" };
const ICONS: Record<CaptureKind, IconName> = { todo: "task", event: "calendar", habit: "habit", note: "note", goal: "target" };
const DONE: Record<CaptureKind, string> = { todo: "Dodano zadanie", event: "Dodano wydarzenie", habit: "Dodano nawyk", note: "Zapisano notatkę", goal: "Dodano cel" };
const LITERAL_LABEL: Record<Literal, string> = { date: "dzień", time: "godzinę", repeat: "powtarzanie" };

export function QuickAdd({
  date,
  today,
  fallback = "todo",
  autoFocus = false,
  onDone,
}: {
  date: string;
  today: string;
  fallback?: CaptureKind;
  autoFocus?: boolean;
  onDone?: () => void;
}) {
  const { addTodo, addEvent, addHabit, addNote, addGoal } = useJournal();
  const toast = useToast();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<CaptureKind | null>(null);
  const [literal, setLiteral] = useState<Literal[]>([]);
  const field = useRef<HTMLInputElement>(null);
  const previewId = useId();
  const typed = text.trim().length > 0;

  const capture = useMemo(
    () => parseCapture(text, { today, date, now: localTime(new Date().toISOString()), fallback, literal, ...(kind && { kind }) }),
    [text, today, date, fallback, literal, kind],
  );
  const parts = describeCapture(capture, today);

  const reset = () => {
    setText("");
    setKind(null);
    setLiteral([]);
  };

  const submit = () => {
    const action = captureAction(capture);
    if (!action) return;
    if (action.kind === "todo") addTodo(action.input);
    if (action.kind === "event") addEvent(action.input);
    if (action.kind === "habit") addHabit(action.input);
    if (action.kind === "note") addNote(action.text, action.day);
    if (action.kind === "goal") addGoal(action.week, action.text);
    toast([DONE[action.kind], ...parts.map(part => part.text)].join(" · "));
    reset();
    if (onDone) onDone();
    else field.current?.focus();
  };

  return (
    <form
      className={`capture${typed ? " typed" : ""}`}
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="capture-field">
        <Icon name="plus" />
        <input
          ref={field}
          value={text}
          onChange={event => {
            setText(event.target.value);
            if (!event.target.value.trim()) {
              setKind(null);
              setLiteral([]);
            }
          }}
          onKeyDown={event => {
            if (event.key === "Escape" && typed) {
              event.stopPropagation();
              reset();
            }
          }}
          placeholder="Co dodać?"
          aria-label="Co dodać"
          aria-describedby={typed ? previewId : undefined}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          maxLength={600}
        />
        {typed && (
          <button type="submit" className="capture-go" disabled={!capture.ready}>
            Dodaj
          </button>
        )}
      </div>

      {typed && (
        <div className="capture-preview" id={previewId}>
          <p className="capture-read" aria-live="polite">
            <Icon name={ICONS[capture.kind]} />
            <b>{KIND_LABEL[capture.kind]}</b>
            {capture.ready ? <span className="capture-title">{capture.title.split("\n")[0]}</span> : <span className="capture-title muted">dopisz, co to ma być</span>}
          </p>
          {parts.length > 0 && (
            <p className="capture-parts">
              {parts.map(part =>
                part.source ? (
                  <button
                    key={part.text}
                    type="button"
                    className="capture-part said"
                    aria-label={`${part.text}. Dotknij, żeby nie czytać tego jako ${LITERAL_LABEL[part.source]}`}
                    onClick={() => setLiteral(current => [...current, part.source!])}
                  >
                    <span>{part.text}</span>
                    <Icon name="x" />
                  </button>
                ) : (
                  <span key={part.text} className="capture-part">
                    {part.text}
                  </span>
                ),
              )}
            </p>
          )}
          <div className="capture-kinds" role="group" aria-label="To jednak coś innego">
            <span aria-hidden="true">albo</span>
            {KINDS.filter(option => option !== capture.kind).map(option => (
              <button key={option} type="button" className="capture-kind" aria-label={`To jednak ${KIND_LABEL[option].toLowerCase()}`} onClick={() => setKind(option)}>
                {SHORT[option]}
              </button>
            ))}
          </div>
        </div>
      )}

    </form>
  );
}
