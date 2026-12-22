import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { snapshot } from "../../harness/fixtures";
import { makeStore, StoreContext } from "../store";
import { ADD_KINDS, AddSheet, type AddKind } from "./AddSheet";
import { JournalContext, type Habit, type JournalState, type NoteEntry, type Todo } from "./data";
import { DayScreen } from "./DayScreen";
import { HabitsScreen } from "./Habits";
import { HabitSheet } from "./HabitSheet";
import { NotesScreen } from "./Notes";
import { NoteScreen } from "./NoteScreen";
import { TaskSheet } from "./TaskSheet";
import { TodosScreen } from "./Todos";

const TODAY = "2026-12-22";
const noop = () => undefined;

const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, text: `Zadanie ${id}`, done: false, createdAt: "2026-12-01T08:00:00.000Z", plannedFor: TODAY, ...extra });
const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({ id, name: `Nawyk ${id}`, versions: [{ from: "2026-12-01", cadence: "daily" }], createdAt: "2026-12-01T07:00:00.000Z", ...extra });
const note = (id: string, text: string, day = TODAY): NoteEntry => ({ id, text, day, createdAt: `${day}T10:00:00.000Z` });

function render(screen: React.ReactNode, journal: Partial<JournalState> = {}): string {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: noop, removeItem: noop });
  const state = { todos: [], habits: [], log: {}, notes: [], goals: [], events: [], features: [], workouts: [], loading: false, error: null, ...journal } as unknown as JournalState;
  const store = makeStore(snapshot, "m-lukasz", { status: "ready", offline: false, admin: false, reload: async () => undefined, apply: noop, signOut: noop });
  return renderToStaticMarkup(
    <StoreContext.Provider value={store}>
      <JournalContext.Provider value={state}>{screen}</JournalContext.Provider>
    </StoreContext.Provider>,
  );
}

const day = (journal: Partial<JournalState> = {}, date = TODAY) => render(<DayScreen date={date} today={TODAY} onDate={noop} onPalette={noop} onAdd={noop} />, journal);

const section = (html: string, id: string) => html.slice(html.indexOf(`aria-labelledby="${id}"`)).split("</section>")[0]!;

describe("the day screen", () => {
  it("keeps habits, tasks and notes in separate sections with their own names", () => {
    const html = day({ todos: [todo("a")], habits: [habit("b")], notes: [note("c", "Notatka c")] });
    expect(html.indexOf(">Nawyki<")).toBeLessThan(html.indexOf(">Zadania<"));
    expect(html.indexOf(">Zadania<")).toBeLessThan(html.indexOf(">Notatki<"));
    expect(section(html, "sec-habits")).toContain("Nawyk b");
    expect(section(html, "sec-habits")).not.toContain("Zadanie a");
    expect(section(html, "sec-todos")).toContain("Zadanie a");
    expect(section(html, "sec-notes")).toContain("Notatka c");
  });

  it("has one control to tick and another to edit on every row", () => {
    const html = day({ todos: [todo("a")], habits: [habit("b")] });
    expect(html).toContain('aria-label="Zadanie a: odhacz"');
    expect(html).toContain('aria-label="Edytuj zadanie: Zadanie a"');
    expect(html).toContain('aria-label="Nawyk b: odhacz"');
    expect(html).toContain('aria-label="Edytuj nawyk: Nawyk b"');
  });

  it("offers one clear step in every empty section", () => {
    const html = day();
    expect(section(html, "sec-habits")).toContain("Dodaj nawyk");
    expect(section(html, "sec-todos")).toContain("Dodaj zadanie");
    expect(section(html, "sec-notes")).toContain("Nowa notatka");
  });

  it("does not push new things into the past and does not let future habits be ticked", () => {
    expect(section(day({}, "2026-12-20"), "sec-todos")).toContain("Tego dnia nie było zadań");
    expect(day({ habits: [habit("b")] }, "2026-12-24")).toContain('aria-disabled="true"');
  });

  it("shows the whole week, with the chosen day marked", () => {
    const html = day({}, "2026-12-24");
    expect(html).toContain('aria-current="date" aria-label="czwartek, 24 grudnia"');
    expect(html).toContain('aria-label="wtorek, 22 grudnia, dziś"');
    expect(html).toContain("Wróć do dzisiejszego dnia");
  });
});

describe("adding", () => {
  const add = (kind: AddKind | null) => render(<AddSheet kind={kind} date={TODAY} today={TODAY} onNote={noop} onClose={noop} />);

  it("asks what to add, by name", () => {
    const html = add(null);
    for (const option of ADD_KINDS) expect(html).toContain(`>${option.label}<`);
    expect(ADD_KINDS.slice(0, 3).map(option => option.kind)).toEqual(["todo", "habit", "note"]);
    expect(html).not.toContain("<textarea");
  });

  it("goes straight to the form when the screen already says what", () => {
    expect(add("todo")).toContain("Nowe zadanie");
    expect(add("habit")).toContain("Nowy nawyk");
    expect(add("event")).toContain("Nowe wydarzenie");
    expect(add("goal")).toContain("Nowy cel tygodnia");
  });

  it("plans a new task for the day being looked at, never for the past", () => {
    const on = (date: string) => render(<AddSheet kind="todo" date={date} today={TODAY} onNote={noop} onClose={noop} />);
    expect(on("2026-12-26")).toContain("sobota, 26 grudnia");
    expect(on("2026-12-20")).toContain("wtorek, 22 grudnia");
  });
});

describe("editing", () => {
  it("shows the date, repeating and deleting of a task at once", () => {
    const html = render(<TaskSheet todo={todo("a", { plannedFor: "2026-12-28", repeat: "weekly" })} today={TODAY} onClose={noop} />);
    for (const text of ["Zadanie a", "poniedziałek, 28 grudnia", "Bez terminu", "Usuń", "Zapisz"]) expect(html).toContain(text);
    expect(html).toContain('class="choice on" aria-pressed="true">Co tydzień');
  });

  it("offers to end a habit or bring it back", () => {
    expect(render(<HabitSheet habit={habit("b")} today={TODAY} onClose={noop} />)).toContain("Zakończ nawyk");
    expect(render(<HabitSheet habit={habit("b", { archivedFrom: "2026-12-10" })} today={TODAY} onClose={noop} />)).toContain("Przywróć nawyk");
  });
});

describe("the full lists", () => {
  it("names the groups of tasks in plain words", () => {
    const html = render(<TodosScreen today={TODAY} onAdd={noop} />, { todos: [todo("a"), todo("b", { plannedFor: "2026-12-29" }), todo("c", { plannedFor: undefined })] });
    for (const title of ["Na dziś", "Zaplanowane", "Bez terminu"]) expect(html).toContain(`>${title}<`);
    expect(html.toLowerCase()).not.toContain("backlog");
  });

  it("keeps ended habits apart", () => {
    const html = render(<HabitsScreen today={TODAY} onAdd={noop} />, { habits: [habit("a"), habit("b", { archivedFrom: "2026-12-10" })] });
    expect(html.indexOf("Nawyk a")).toBeLessThan(html.indexOf("Zakończone"));
    expect(html.indexOf("Zakończone")).toBeLessThan(html.indexOf("Nawyk b"));
  });

  it("lists notes by their first line and links to the full screen", () => {
    const html = render(<NotesScreen today={TODAY} onAdd={noop} />, { notes: [note("n1", "# Zakupy\n- mleko")] });
    expect(html).toContain('href="#/dzien/notatki/n1"');
    expect(html).toContain(">Zakupy<");
    expect(html).not.toContain("# Zakupy");
  });

  it("says what each empty list is for", () => {
    expect(render(<HabitsScreen today={TODAY} onAdd={noop} />)).toContain("Zacznij od jednego nawyku");
    expect(render(<TodosScreen today={TODAY} onAdd={noop} />)).toContain("Nie masz jeszcze zadań");
    expect(render(<NotesScreen today={TODAY} onAdd={noop} />)).toContain("Pierwsza notatka czeka");
  });
});

describe("a note on the full screen", () => {
  it("opens the words for writing, with delete in sight and no save button", () => {
    const html = render(<NoteScreen id="n1" day={TODAY} />, { notes: [note("n1", "Zwykłe zdanie")] });
    expect(html).toContain("Zwykłe zdanie</textarea>");
    expect(html).toContain("Usuń");
    expect(html).not.toContain("Zapisz");
    expect(html).not.toContain("Podgląd");
  });

  it("says so when the note is gone, and waits while loading", () => {
    expect(render(<NoteScreen id="n9" day={TODAY} />)).toContain("Tej notatki już nie ma");
    expect(render(<NoteScreen id="n9" day={TODAY} />, { loading: true })).not.toContain("Tej notatki już nie ma");
  });
});
