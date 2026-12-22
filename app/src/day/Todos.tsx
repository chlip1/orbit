import { useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/design/Icon";
import { BackLink, SectionHead } from "@/ui";
import { useJournal, type Todo } from "./data";
import { taskGroups, taskMeta, withoutTick } from "./features/tasks/taskGroups";
import { Check, ItemRow, Nudge, RowsLoading, useLinger } from "./Item";
import { TaskSheet } from "./TaskSheet";
import { useUndo } from "./useUndo";

const PAGE = 10;

function TaskRow({ todo, date, today, onTick, onOpen }: { todo: Todo; date: string; today: string; onTick: () => void; onOpen: () => void }) {
  const meta = taskMeta(todo, date, today);
  return (
    <ItemRow
      title={todo.text}
      done={todo.done}
      openLabel={`Edytuj zadanie: ${todo.text}`}
      onOpen={onOpen}
      meta={
        meta.length > 0 &&
        meta.map((part, index) => (
          <span key={part.text} className={part.late ? "late" : undefined}>
            {index > 0 && " · "}
            {part.text}
          </span>
        ))
      }
      check={<Check done={todo.done} shape="square" label={`${todo.text}: ${todo.done ? "zrobione, odznacz" : "odhacz"}`} onClick={onTick} />}
    />
  );
}

export function useTasks() {
  const { todos, patchTodo } = useJournal();
  const undoable = useUndo();
  const [ticked, linger] = useLinger();
  const shown = useMemo(() => withoutTick(todos, ticked), [todos, ticked]);
  const byId = useMemo(() => new Map(todos.map(todo => [todo.id, todo])), [todos]);
  const tick = (todo: Todo) => {
    if (!todo.done) {
      linger(todo.id);
      undoable(`Zrobione: ${todo.text}`, () => patchTodo(todo.id, { done: false }));
    }
    patchTodo(todo.id, { done: !todo.done });
  };
  return { shown, actual: (todo: Todo) => byId.get(todo.id) ?? todo, tick };
}

export function TaskList({ open, done = [], date, today, tasks, onOpen }: { open: Todo[]; done?: Todo[]; date: string; today: string; tasks: ReturnType<typeof useTasks>; onOpen: (todo: Todo) => void }) {
  const [showDone, setShowDone] = useState<boolean | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const doneOpen = showDone ?? done.length <= 3;
  const row = (item: Todo) => {
    const todo = tasks.actual(item);
    return <TaskRow key={todo.id} todo={todo} date={date} today={today} onTick={() => tasks.tick(todo)} onOpen={() => onOpen(todo)} />;
  };
  return (
    <ul className="list items">
      {open.slice(0, limit).map(row)}
      {open.length > limit && (
        <li className="item item-more">
          <button type="button" className="link" onClick={() => setLimit(open.length)}>
            Pokaż pozostałe ({open.length - limit})
          </button>
        </li>
      )}
      {done.length > 0 && (
        <li className="item item-more">
          <button type="button" className="fold" aria-expanded={doneOpen} onClick={() => setShowDone(!doneOpen)}>
            Zrobione ({done.length})
            <Icon name={doneOpen ? "up" : "down"} />
          </button>
        </li>
      )}
      {doneOpen && done.map(row)}
    </ul>
  );
}

const DONE_SHOWN = 30;

export function TodosScreen({ today, onAdd }: { today: string; onAdd: () => void }) {
  const { todos, loading } = useJournal();
  const tasks = useTasks();
  const [editing, setEditing] = useState<string | null>(null);
  const groups = useMemo(() => taskGroups(tasks.shown, today), [tasks.shown, today]);
  const [showDone, setShowDone] = useState(false);
  const edited = todos.find(todo => todo.id === editing);
  const nothing = groups.due.length + groups.upcoming.length + groups.someday.length === 0;

  const section = (id: string, title: string, open: Todo[], empty?: ReactNode) =>
    (open.length > 0 || empty) && (
      <section className="sec" aria-labelledby={id}>
        <SectionHead title={title} id={id}>
          {open.length > 0 && <span className="sec-meta num">{open.length}</span>}
        </SectionHead>
        {open.length > 0 ? <TaskList open={open} date={today} today={today} tasks={tasks} onOpen={todo => setEditing(todo.id)} /> : empty}
      </section>
    );

  return (
    <div className="page day">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Zadania</h1>
        {!loading && !nothing && <p className="lead">Dotknij zadania, żeby zmienić treść albo termin.</p>}
      </header>

      {loading ? (
        <section className="sec">
          <RowsLoading count={5} />
        </section>
      ) : nothing ? (
        <section className="sec">
          <Nudge icon="task" title={groups.done.length > 0 ? "Wszystko zrobione" : "Nie masz jeszcze zadań"} action="Dodaj zadanie" onAction={onAdd}>
            {groups.done.length > 0 ? "Żadne zadanie nie czeka." : "Wpisz, co masz zrobić. Termin możesz ustawić od razu albo później."}
          </Nudge>
        </section>
      ) : (
        <>
          {section("sec-due", "Na dziś", groups.due, <p className="calm">Na dziś nic nie czeka.</p>)}
          {section("sec-upcoming", "Zaplanowane", groups.upcoming)}
          {section("sec-someday", "Bez terminu", groups.someday)}
        </>
      )}

      {!loading && groups.done.length > 0 && (
        <section className="sec">
          <button type="button" className="fold" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            Ostatnio zrobione
            <Icon name={showDone ? "up" : "down"} />
          </button>
          {showDone && <TaskList open={groups.done.slice(0, DONE_SHOWN)} date={today} today={today} tasks={tasks} onOpen={todo => setEditing(todo.id)} />}
        </section>
      )}

      {edited && <TaskSheet key={edited.id} todo={edited} today={today} onClose={() => setEditing(null)} />}
    </div>
  );
}
