import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/design/Icon";
import { BackLink, Segment, SectionHead } from "@/ui";
import { useJournal, type Repeat, type Todo, type TodoPatch } from "./data";
import { Check } from "./Habits";
import { addDays, ageLabel, daysBetween, isoDay, relativeDayLabel, shortLabel } from "./lib/day";

const STALE_DAYS = 14;
const PAGE = 8;

export type TaskAction = "today" | "tomorrow" | "unplan";

const ACTION_LABEL: Record<TaskAction, string> = { today: "Na dziś", tomorrow: "Na jutro", unplan: "Do backlogu" };

/** Wiersz zadania: dotknięcie treści rozwija narzędzia (edycja, przeniesienie, usunięcie), więc nie wiszą stale. */
export function TaskRow({
  todo,
  today,
  date,
  actions,
  onPatch,
  onRemove,
}: {
  todo: Todo;
  today: string;
  date: string;
  actions?: TaskAction[];
  onPatch: (changes: TodoPatch) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(todo.text);

  const commit = () => {
    const value = draft.trim();
    setEditing(false);
    setOpen(false);
    if (value && value !== todo.text) onPatch({ text: value });
    else setDraft(todo.text);
  };

  const carried = todo.plannedFor && todo.plannedFor < date ? daysBetween(todo.plannedFor, date) : 0;
  const stale = !todo.done && !todo.plannedFor && daysBetween(isoDay(new Date(todo.createdAt)), today) >= STALE_DAYS;
  const when = !todo.done && !stale && carried === 0 && todo.plannedFor && todo.plannedFor > date ? relativeDayLabel(todo.plannedFor, today) : null;

  return (
    <li className={`list-row todo${todo.done ? " done" : ""}${open ? " open" : ""}`}>
      <div className="todo-line">
        <Check done={todo.done} shape="square" label={todo.done ? `Odznacz: ${todo.text}` : `Odhacz: ${todo.text}`} onClick={() => onPatch({ done: !todo.done })} />
        {editing ? (
          <input
            autoFocus
            className="input todo-input"
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={event => {
              if (event.key === "Enter") commit();
              if (event.key === "Escape") {
                setDraft(todo.text);
                setEditing(false);
              }
            }}
            aria-label="Treść zadania"
          />
        ) : (
          <button type="button" className="todo-text" aria-expanded={open} onClick={() => setOpen(current => !current)}>
            {todo.text}
          </button>
        )}
        <span className="todo-tags">
          {todo.repeat && <Icon name="spin" className="todo-repeat" label="zadanie cykliczne" />}
          {carried > 0 && <span className="tag warn">{carried === 1 ? "z wczoraj" : `${carried} dni`}</span>}
          {stale && <span className="tag warn">wisi {ageLabel(todo.createdAt, today)}</span>}
          {when && <span className="tag">{when}</span>}
        </span>
      </div>
      {open && !editing && (
        <div className="todo-tools">
          <button type="button" className="chip" onClick={() => setEditing(true)}>
            <Icon name="edit" /> Edytuj
          </button>
          {!todo.done &&
            actions?.map(action => (
              <button
                key={action}
                type="button"
                className="chip"
                onClick={() => {
                  setOpen(false);
                  onPatch({ plannedFor: action === "today" ? today : action === "tomorrow" ? addDays(today, 1) : null });
                }}
              >
                <Icon name={action === "unplan" ? "x" : action === "today" ? "left" : "right"} /> {ACTION_LABEL[action]}
              </button>
            ))}
          <button type="button" className="chip chip-danger" onClick={onRemove}>
            <Icon name="trash" /> Usuń
          </button>
        </div>
      )}
    </li>
  );
}

export type When = "day" | "next" | "custom" | "backlog";

export function TodoForm({ date, today, onDone, autoFocus = false }: { date: string; today: string; onDone?: () => void; autoFocus?: boolean }) {
  const { addTodo } = useJournal();
  const [text, setText] = useState("");
  const [when, setWhen] = useState<When>("day");
  const [customDate, setCustomDate] = useState(date);
  const [repeat, setRepeat] = useState<Repeat | "none">("none");
  useEffect(() => setCustomDate(date), [date]);
  const isToday = date === today;
  const plannedFor = when === "backlog" ? undefined : when === "day" ? date : when === "next" ? addDays(date, 1) : customDate;

  const submit = () => {
    const value = text.trim();
    if (!value) return;
    addTodo({ text: value, ...(plannedFor && { plannedFor }), ...(repeat !== "none" && { repeat }) });
    setText("");
    setRepeat("none");
    onDone?.();
  };

  return (
    <form
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="field">
        <span>Co trzeba zrobić?</span>
        <input autoFocus={autoFocus} value={text} onChange={event => setText(event.target.value)} maxLength={300} />
      </label>
      <div className="field">
        <span>Kiedy</span>
        <Segment
          label="Kiedy"
          value={when}
          onChange={setWhen}
          options={[
            ["day", isToday ? "Dziś" : shortLabel(date)],
            ["next", isToday ? "Jutro" : "Dzień później"],
            ["custom", "Inny"],
            ["backlog", "Backlog"],
          ]}
        />
        {when === "custom" && <input type="date" value={customDate} onChange={event => setCustomDate(event.target.value)} aria-label="Wybierz dzień" />}
      </div>
      <div className="field">
        <span>Powtarzaj</span>
        <Segment
          label="Powtarzaj"
          value={repeat}
          onChange={setRepeat}
          options={[
            ["none", "Nie"],
            ["daily", "Dzień"],
            ["weekly", "Tydzień"],
            ["monthly", "Miesiąc"],
          ]}
        />
      </div>
      <button type="submit" className="btn primary wide" disabled={!text.trim()}>
        Dodaj zadanie
      </button>
    </form>
  );
}

function Capped({ items, render }: { items: Todo[]; render: (todo: Todo) => ReactNode }) {
  const [limit, setLimit] = useState(PAGE);
  const rest = items.length - limit;
  return (
    <>
      {items.slice(0, limit).map(render)}
      {items.length > PAGE && (
        <li className="list-row list-more">
          <button type="button" className="link" onClick={() => setLimit(current => (rest > 0 ? current + PAGE : PAGE))}>
            {rest > 0 ? `Pokaż więcej (${rest})` : "Pokaż mniej"}
          </button>
        </li>
      )}
    </>
  );
}

export function TodosScreen({ date, today }: { date: string; today: string }) {
  const { todos, loading, patchTodo, removeTodo } = useJournal();
  const [adding, setAdding] = useState(false);
  const dueToday = useMemo(() => todos.filter(todo => !todo.done && todo.plannedFor && todo.plannedFor <= today).sort((a, b) => (a.plannedFor ?? "").localeCompare(b.plannedFor ?? "")), [todos, today]);
  const upcoming = useMemo(() => todos.filter(todo => !todo.done && todo.plannedFor && todo.plannedFor > today).sort((a, b) => (a.plannedFor ?? "").localeCompare(b.plannedFor ?? "")), [todos, today]);
  const backlog = useMemo(() => todos.filter(todo => !todo.done && !todo.plannedFor).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [todos]);
  const stale = useMemo(() => backlog.filter(todo => daysBetween(isoDay(new Date(todo.createdAt)), today) >= STALE_DAYS), [backlog, today]);
  const overdue = dueToday.filter(todo => todo.plannedFor && todo.plannedFor < today).length;
  const row = (actions: TaskAction[]) => (todo: Todo) => (
    <TaskRow key={todo.id} todo={todo} today={today} date={today} actions={actions} onPatch={changes => patchTodo(todo.id, changes)} onRemove={() => removeTodo(todo.id)} />
  );

  return (
    <div className="page">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Zadania</h1>
        <p className="lead">
          {loading
            ? "Wczytuję…"
            : dueToday.length + upcoming.length + backlog.length === 0
              ? "Nic nie czeka."
              : [dueToday.length > 0 && `${dueToday.length} na dziś`, upcoming.length > 0 && `${upcoming.length} później`, backlog.length > 0 && `${backlog.length} w backlogu`].filter(Boolean).join(" · ")}
        </p>
      </header>

      <section className="sec">
        <SectionHead title={`Do zrobienia · ${dueToday.length}`}>
          {overdue > 0 ? <span className="tag warn">{overdue} zaległe</span> : !adding && (
            <button type="button" className="link" onClick={() => setAdding(true)}>
              <Icon name="plus" /> Nowe
            </button>
          )}
        </SectionHead>
        {adding && (
          <div className="panel">
            <TodoForm date={date} today={today} autoFocus onDone={() => setAdding(false)} />
          </div>
        )}
        <ul className="list">
          {loading && (
            <li className="list-row">
              <i className="sk sk-dot" />
              <i className="sk w70" />
            </li>
          )}
          {!loading && dueToday.length === 0 && <li className="list-empty">Na dziś nic nie czeka.</li>}
          {dueToday.map(row(["tomorrow", "unplan"]))}
        </ul>
      </section>

      {upcoming.length > 0 && (
        <section className="sec">
          <SectionHead title={`Zaplanowane dalej · ${upcoming.length}`} />
          <ul className="list">
            <Capped items={upcoming} render={row(["today", "unplan"])} />
          </ul>
        </section>
      )}

      {stale.length > 0 && (
        <section className="sec">
          <SectionHead title={`Wisi od dawna · ${stale.length}`} />
          <p className="sec-lede">Leżą w backlogu ponad dwa tygodnie. Zaplanuj je albo odpuść; jedno i drugie jest w porządku.</p>
          <ul className="list">{stale.map(row(["today", "tomorrow"]))}</ul>
        </section>
      )}

      <section className="sec">
        <SectionHead title={`Backlog · ${backlog.length}`} />
        <ul className="list">
          {backlog.length === 0 ? <li className="list-empty">Backlog jest pusty.</li> : <Capped items={backlog} render={row(["today", "tomorrow"])} />}
        </ul>
      </section>
    </div>
  );
}
