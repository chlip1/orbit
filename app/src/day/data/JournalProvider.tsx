import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ApiError, api } from "./client";
import type {
  CalendarEvent,
  EventInput,
  EventPatch,
  Feature,
  Goal,
  Habit,
  HabitInput,
  HabitLog,
  HabitPatch,
  NoteEntry,
  Todo,
  TodoInput,
  TodoPatch,
  WorkoutInput,
  WorkoutSession,
} from "./types";
import { Removals } from "./removals";
import { WriteQueue } from "./writeQueue";
import { currentDay } from "@/day/lib/day";
import { useToast } from "@/ui";

export type Undo = () => boolean;

export interface JournalState {
  todos: Todo[];
  habits: Habit[];
  log: HabitLog;
  notes: NoteEntry[];
  goals: Goal[];
  events: CalendarEvent[];
  features: Feature[];
  workouts: WorkoutSession[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  addTodo: (input: TodoInput) => Promise<Todo | null>;
  patchTodo: (id: string, changes: TodoPatch) => void;
  removeTodo: (id: string) => Undo;
  addHabit: (input: HabitInput) => Promise<Habit | null>;
  patchHabit: (id: string, changes: HabitPatch) => void;
  removeHabit: (id: string, force?: boolean) => Undo;
  tickHabit: (date: string, habitId: string, done: boolean) => void;
  addNote: (text: string, day: string) => Promise<NoteEntry>;
  saveNote: (id: string, text: string) => Promise<void>;
  removeNote: (id: string) => Undo;
  addGoal: (week: string, text: string) => Promise<Goal | null>;
  patchGoal: (id: string, changes: { text?: string; done?: boolean }) => void;
  removeGoal: (id: string) => Undo;
  addEvent: (input: EventInput) => Promise<CalendarEvent | null>;
  patchEvent: (id: string, changes: EventPatch) => void;
  removeEvent: (id: string) => Undo;
  putWorkout: (date: string, input: WorkoutInput) => void;
  removeWorkout: (date: string) => void;
}

export const JournalContext = createContext<JournalState | null>(null);

const message = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : error instanceof Error ? error.message : fallback;

const REVALIDATE_AFTER_MS = 20_000;
const FETCH_ATTEMPTS = 4;

export function JournalProvider({ children }: { children: ReactNode }) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [log, setLog] = useState<HabitLog>({});
  const [notes, setNotes] = useState<NoteEntry[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const toast = useToast();
  const inFlight = useRef<Promise<void> | null>(null);
  const loadedAt = useRef(0);
  const [queue] = useState(() => new WriteQueue());
  const [removals] = useState(() => new Removals(setHidden));
  const latestLog = useRef<HabitLog>({});

  const applyLog = useCallback((next: HabitLog) => {
    latestLog.current = next;
    setLog(next);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      for (let attempt = 1; ; attempt += 1) {
        await queue.idle();
        const stamp = queue.stamp;
        const account = api.get<{ features: Feature[] }>("/me").then(async me => ({
          features: me.features,
          workouts: me.features.includes("workouts")
            ? (await api.get<{ sessions: WorkoutSession[] }>("/workouts")).sessions
            : [],
        }));
        const [t, h, l, n, g, e, a] = await Promise.all([
          api.get<{ todos: Todo[] }>("/todos"),
          api.get<{ habits: Habit[] }>("/habits"),
          api.get<{ log: HabitLog }>("/habits/log"),
          api.get<{ notes: NoteEntry[] }>("/notes"),
          api.get<{ goals: Goal[] }>("/goals"),
          api.get<{ events: CalendarEvent[] }>("/events"),
          account,
        ]);
        if (queue.stamp !== stamp && attempt < FETCH_ATTEMPTS) continue;
        setTodos(t.todos);
        setHabits(h.habits);
        applyLog(l.log);
        setNotes(n.notes);
        setGoals(g.goals);
        setEvents(e.events);
        setFeatures(a.features);
        setWorkouts(a.workouts);
        setError(null);
        return;
      }
    } catch (e) {
      setError(message(e, "Nie udało się pobrać danych"));
    } finally {
      setLoading(false);
    }
  }, [queue, applyLog]);

  const load = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    const run = fetchAll().finally(() => {
      inFlight.current = null;
      loadedAt.current = Date.now();
    });
    inFlight.current = run;
    return run;
  }, [fetchAll]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const revalidate = () => {
      if (document.hidden) return;
      if (Date.now() - loadedAt.current < REVALIDATE_AFTER_MS) return;
      void load();
    };
    window.addEventListener("visibilitychange", revalidate);
    window.addEventListener("focus", revalidate);
    return () => {
      window.removeEventListener("visibilitychange", revalidate);
      window.removeEventListener("focus", revalidate);
    };
  }, [load]);

  useEffect(() => {
    const settle = () => {
      if (document.hidden) removals.flush();
    };
    const leave = () => removals.flush();
    document.addEventListener("visibilitychange", settle);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", settle);
      window.removeEventListener("pagehide", leave);
      removals.flush();
    };
  }, [removals]);

  const fail = useCallback(
    (e: unknown, fallback: string) => {
      toast(e instanceof ApiError ? message(e, fallback) : `${fallback}. Sprawdź połączenie.`);
      void load();
    },
    [load, toast]
  );

  const addTodo = useCallback(
    async (input: TodoInput) => {
      try {
        const created = await queue.run("todo:new", () => api.post<Todo>("/todos", input));
        setTodos(current => [...current, created]);
        return created;
      } catch (e) {
        fail(e, "Nie udało się dodać zadania");
        return null;
      }
    },
    [fail, queue]
  );

  const patchTodo = useCallback(
    (id: string, changes: TodoPatch) => {
      setTodos(current =>
        current.map(todo =>
          todo.id === id
            ? {
                ...todo,
                ...(changes.text !== undefined && { text: changes.text }),
                ...(changes.done !== undefined && {
                  done: changes.done,
                  doneAt: changes.done ? new Date().toISOString() : undefined,
                }),
                ...(changes.plannedFor !== undefined && { plannedFor: changes.plannedFor ?? undefined }),
                ...(changes.repeat !== undefined && { repeat: changes.repeat ?? undefined }),
              }
            : todo
        )
      );
      queue
        .run(`todo:${id}`, () => api.patch<Todo>(`/todos/${id}`, changes))
        .then(updated => {
          if (changes.done !== undefined && updated.repeat) void load();
        })
        .catch(e => fail(e, "Nie udało się zapisać zadania"));
    },
    [fail, load, queue]
  );

  const removeTodo = useCallback(
    (id: string) =>
      removals.schedule(id, () => {
        setTodos(current => current.filter(todo => todo.id !== id));
        queue.run(`todo:${id}`, () => api.del(`/todos/${id}`)).catch(e => fail(e, "Nie udało się usunąć zadania"));
      }),
    [fail, queue, removals]
  );

  const addHabit = useCallback(
    async (input: HabitInput) => {
      try {
        const created = await queue.run("habit:new", () => api.post<Habit>("/habits", input));
        setHabits(current => [...current, created]);
        return created;
      } catch (e) {
        fail(e, "Nie udało się dodać nawyku");
        return null;
      }
    },
    [fail, queue]
  );

  const patchHabit = useCallback(
    (id: string, changes: HabitPatch) => {
      if (changes.name !== undefined) setHabits(current => current.map(habit => (habit.id === id ? { ...habit, name: changes.name! } : habit)));
      queue
        .run(`habit:${id}`, () => api.patch<Habit>(`/habits/${id}`, changes))
        .then(updated => setHabits(current => current.map(habit => (habit.id === id ? updated : habit))))
        .catch(e => fail(e, "Nie udało się zapisać nawyku"));
    },
    [fail, queue]
  );

  const removeHabit = useCallback(
    (id: string, force = false) =>
      removals.schedule(id, () => {
        setHabits(current => current.filter(habit => habit.id !== id));
        queue
          .run(`habit:${id}`, () => api.del(`/habits/${id}${force ? "?force=true" : ""}`))
          .then(() => {
            if (force) void load();
          })
          .catch(e => fail(e, "Nie udało się usunąć nawyku"));
      }),
    [fail, load, queue, removals]
  );

  const tickHabit = useCallback(
    (date: string, habitId: string, done: boolean) => {
      const others = (latestLog.current[date] ?? []).filter(id => id !== habitId);
      applyLog({ ...latestLog.current, [date]: done ? [...others, habitId] : others });
      queue
        .run(`log:${date}`, () => api.put(`/habits/log/${date}`, { habitIds: latestLog.current[date] ?? [] }))
        .catch(e => fail(e, "Nie udało się zapisać odhaczenia"));
    },
    [applyLog, fail, queue]
  );

  const addNote = useCallback(
    async (text: string, day: string) => {
      const created = await queue.run("note:new", () => api.post<NoteEntry>("/notes", { text, day }));
      setNotes(current => [created, ...current]);
      return created;
    },
    [queue]
  );

  const saveNote = useCallback(
    async (id: string, text: string) => {
      setNotes(current => current.map(note => (note.id === id ? { ...note, text } : note)));
      const updated = await queue.run(`note:${id}`, () => api.patch<NoteEntry>(`/notes/${id}`, { text }));
      setNotes(current => current.map(note => (note.id === id ? updated : note)));
    },
    [queue]
  );

  const removeNote = useCallback(
    (id: string) =>
      removals.schedule(id, () => {
        setNotes(current => current.filter(note => note.id !== id));
        queue.run(`note:${id}`, () => api.del(`/notes/${id}`)).catch(e => fail(e, "Nie udało się usunąć notatki"));
      }),
    [fail, queue, removals]
  );

  const addGoal = useCallback(
    async (week: string, text: string) => {
      try {
        const created = await queue.run("goal:new", () => api.post<Goal>("/goals", { week, text }));
        setGoals(current => [...current, created]);
        return created;
      } catch (e) {
        fail(e, "Nie udało się dodać celu");
        return null;
      }
    },
    [fail, queue]
  );

  const patchGoal = useCallback(
    (id: string, changes: { text?: string; done?: boolean }) => {
      setGoals(current => current.map(goal => (goal.id === id ? { ...goal, ...changes } : goal)));
      queue.run(`goal:${id}`, () => api.patch<Goal>(`/goals/${id}`, changes)).catch(e => fail(e, "Nie udało się zapisać celu"));
    },
    [fail, queue]
  );

  const removeGoal = useCallback(
    (id: string) =>
      removals.schedule(id, () => {
        setGoals(current => current.filter(goal => goal.id !== id));
        queue.run(`goal:${id}`, () => api.del(`/goals/${id}`)).catch(e => fail(e, "Nie udało się usunąć celu"));
      }),
    [fail, queue, removals]
  );

  const addEvent = useCallback(
    async (input: EventInput) => {
      try {
        const created = await queue.run("event:new", () => api.post<CalendarEvent>("/events", input));
        setEvents(current => [...current, created]);
        return created;
      } catch (e) {
        fail(e, "Nie udało się dodać wydarzenia");
        return null;
      }
    },
    [fail, queue]
  );

  const patchEvent = useCallback(
    (id: string, changes: EventPatch) => {
      queue
        .run(`event:${id}`, () => api.patch<CalendarEvent>(`/events/${id}`, changes))
        .then(updated => setEvents(current => current.map(event => (event.id === id ? updated : event))))
        .catch(e => fail(e, "Nie udało się zapisać wydarzenia"));
    },
    [fail, queue]
  );

  const removeEvent = useCallback(
    (id: string) =>
      removals.schedule(id, () => {
        setEvents(current => current.filter(event => event.id !== id));
        queue.run(`event:${id}`, () => api.del(`/events/${id}`)).catch(e => fail(e, "Nie udało się usunąć wydarzenia"));
      }),
    [fail, queue, removals]
  );

  const putWorkout = useCallback(
    (date: string, input: WorkoutInput) => {
      const optimistic: WorkoutSession = { date, ...input, updatedAt: new Date().toISOString() };
      setWorkouts(current =>
        [...current.filter(session => session.date !== date), optimistic].sort((a, b) => a.date.localeCompare(b.date))
      );
      queue.run("workouts", () => api.put<WorkoutSession>(`/workouts/${date}`, input)).catch(e => fail(e, "Nie udało się zapisać treningu"));
    },
    [fail, queue]
  );

  const removeWorkout = useCallback(
    (date: string) => {
      setWorkouts(current => current.filter(session => session.date !== date));
      queue.run("workouts", () => api.del(`/workouts/${date}`)).catch(e => fail(e, "Nie udało się usunąć treningu"));
    },
    [fail, queue]
  );

  const visible = useMemo(() => {
    const keep = <T extends { id: string }>(items: T[]) => (hidden.size === 0 ? items : items.filter(item => !hidden.has(item.id)));
    return { todos: keep(todos), habits: keep(habits), notes: keep(notes), goals: keep(goals), events: keep(events) };
  }, [hidden, todos, habits, notes, goals, events]);

  const value = useMemo<JournalState>(
    () => ({
      ...visible,
      log,
      features,
      workouts,
      loading,
      error,
      reload: () => void load(),
      addTodo,
      patchTodo,
      removeTodo,
      addHabit,
      patchHabit,
      removeHabit,
      tickHabit,
      addNote,
      saveNote,
      removeNote,
      addGoal,
      patchGoal,
      removeGoal,
      addEvent,
      patchEvent,
      removeEvent,
      putWorkout,
      removeWorkout,
    }),
    [
      visible,
      log,
      features,
      workouts,
      loading,
      error,
      load,
      addTodo,
      patchTodo,
      removeTodo,
      addHabit,
      patchHabit,
      removeHabit,
      tickHabit,
      addNote,
      saveNote,
      removeNote,
      addGoal,
      patchGoal,
      removeGoal,
      addEvent,
      patchEvent,
      removeEvent,
      putWorkout,
      removeWorkout,
    ]
  );

  return <JournalContext.Provider value={value}>{children}</JournalContext.Provider>;
}

export function useJournal(): JournalState {
  const ctx = useContext(JournalContext);
  if (!ctx) throw new Error("useJournal must be used inside JournalProvider");
  return ctx;
}

export const todayOf = () => currentDay();
