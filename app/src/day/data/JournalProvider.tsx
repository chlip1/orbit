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
import { currentDay } from "@/day/lib/day";

interface JournalState {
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
  addTodo: (input: TodoInput) => void;
  patchTodo: (id: string, changes: TodoPatch) => void;
  removeTodo: (id: string) => void;
  addHabit: (input: HabitInput) => void;
  patchHabit: (id: string, changes: HabitPatch) => void;
  removeHabit: (id: string, force?: boolean) => void;
  toggleHabit: (date: string, habitId: string) => void;
  addNote: (text: string, day: string) => void;
  patchNote: (id: string, text: string) => void;
  removeNote: (id: string) => void;
  addGoal: (week: string, text: string) => void;
  patchGoal: (id: string, changes: { text?: string; done?: boolean }) => void;
  removeGoal: (id: string) => void;
  addEvent: (input: EventInput) => void;
  patchEvent: (id: string, changes: EventPatch) => void;
  removeEvent: (id: string) => void;
  putWorkout: (date: string, input: WorkoutInput) => void;
  removeWorkout: (date: string) => void;
}

const Ctx = createContext<JournalState | null>(null);

const message = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : error instanceof Error ? error.message : fallback;

const REVALIDATE_AFTER_MS = 20_000;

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

  const inFlight = useRef<Promise<void> | null>(null);
  const loadedAt = useRef(0);
  const workoutWrites = useRef<Promise<void>>(Promise.resolve());

  const fetchAll = useCallback(async () => {
    try {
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
      setTodos(t.todos);
      setHabits(h.habits);
      setLog(l.log);
      setNotes(n.notes);
      setGoals(g.goals);
      setEvents(e.events);
      setFeatures(a.features);
      setWorkouts(a.workouts);
      setError(null);
    } catch (e) {
      setError(message(e, "Nie udało się pobrać danych"));
    } finally {
      setLoading(false);
    }
  }, []);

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

  const fail = useCallback((e: unknown, fallback: string) => {
    setError(message(e, fallback));
    void load();
  }, [load]);

  const addTodo = useCallback(
    (input: TodoInput) => {
      api
        .post<Todo>("/todos", input)
        .then(created => setTodos(current => [...current, created]))
        .catch(e => fail(e, "Nie udało się dodać zadania"));
    },
    [fail]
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
      api
        .patch<Todo>(`/todos/${id}`, changes)
        .then(() => {
          if (changes.done === true) void load();
        })
        .catch(e => fail(e, "Nie udało się zapisać zadania"));
    },
    [fail, load]
  );

  const removeTodo = useCallback(
    (id: string) => {
      setTodos(current => current.filter(todo => todo.id !== id));
      api.del(`/todos/${id}`).catch(e => fail(e, "Nie udało się usunąć zadania"));
    },
    [fail]
  );

  const addHabit = useCallback(
    (input: HabitInput) => {
      api
        .post<Habit>("/habits", input)
        .then(created => setHabits(current => [...current, created]))
        .catch(e => fail(e, "Nie udało się dodać nawyku"));
    },
    [fail]
  );

  const patchHabit = useCallback(
    (id: string, changes: HabitPatch) => {
      api
        .patch<Habit>(`/habits/${id}`, changes)
        .then(updated => setHabits(current => current.map(habit => (habit.id === id ? updated : habit))))
        .catch(e => fail(e, "Nie udało się zapisać nawyku"));
    },
    [fail]
  );

  const removeHabit = useCallback(
    (id: string, force = false) => {
      api
        .del(`/habits/${id}${force ? "?force=true" : ""}`)
        .then(() => {
          setHabits(current => current.filter(habit => habit.id !== id));
          if (force) void load();
        })
        .catch(e => fail(e, "Nie udało się usunąć nawyku"));
    },
    [fail, load]
  );

  const toggleHabit = useCallback(
    (date: string, habitId: string) => {
      const before = log[date] ?? [];
      const next = before.includes(habitId) ? before.filter(id => id !== habitId) : [...before, habitId];
      setLog(current => ({ ...current, [date]: next }));
      api.put(`/habits/log/${date}`, { habitIds: next }).catch(e => {
        setLog(current => ({ ...current, [date]: before }));
        setError(message(e, "Nie udało się zapisać odhaczenia"));
      });
    },
    [log]
  );

  const addNote = useCallback(
    (text: string, day: string) => {
      api
        .post<NoteEntry>("/notes", { text, day })
        .then(created => setNotes(current => [created, ...current]))
        .catch(e => fail(e, "Nie udało się zapisać wpisu"));
    },
    [fail]
  );

  const patchNote = useCallback(
    (id: string, text: string) => {
      setNotes(current => current.map(note => (note.id === id ? { ...note, text } : note)));
      api.patch<NoteEntry>(`/notes/${id}`, { text }).catch(e => fail(e, "Nie udało się zapisać wpisu"));
    },
    [fail]
  );

  const removeNote = useCallback(
    (id: string) => {
      setNotes(current => current.filter(note => note.id !== id));
      api.del(`/notes/${id}`).catch(e => fail(e, "Nie udało się usunąć wpisu"));
    },
    [fail]
  );

  const addGoal = useCallback(
    (week: string, text: string) => {
      api
        .post<Goal>("/goals", { week, text })
        .then(created => setGoals(current => [...current, created]))
        .catch(e => fail(e, "Nie udało się dodać celu"));
    },
    [fail]
  );

  const patchGoal = useCallback(
    (id: string, changes: { text?: string; done?: boolean }) => {
      setGoals(current => current.map(goal => (goal.id === id ? { ...goal, ...changes } : goal)));
      api.patch<Goal>(`/goals/${id}`, changes).catch(e => fail(e, "Nie udało się zapisać celu"));
    },
    [fail]
  );

  const removeGoal = useCallback(
    (id: string) => {
      setGoals(current => current.filter(goal => goal.id !== id));
      api.del(`/goals/${id}`).catch(e => fail(e, "Nie udało się usunąć celu"));
    },
    [fail]
  );

  const addEvent = useCallback(
    (input: EventInput) => {
      api
        .post<CalendarEvent>("/events", input)
        .then(created => setEvents(current => [...current, created]))
        .catch(e => fail(e, "Nie udało się dodać wydarzenia"));
    },
    [fail]
  );

  const patchEvent = useCallback(
    (id: string, changes: EventPatch) => {
      api
        .patch<CalendarEvent>(`/events/${id}`, changes)
        .then(updated => setEvents(current => current.map(event => (event.id === id ? updated : event))))
        .catch(e => fail(e, "Nie udało się zapisać wydarzenia"));
    },
    [fail]
  );

  const removeEvent = useCallback(
    (id: string) => {
      setEvents(current => current.filter(event => event.id !== id));
      api.del(`/events/${id}`).catch(e => fail(e, "Nie udało się usunąć wydarzenia"));
    },
    [fail]
  );

  const putWorkout = useCallback(
    (date: string, input: WorkoutInput) => {
      const optimistic: WorkoutSession = { date, ...input, updatedAt: new Date().toISOString() };
      setWorkouts(current =>
        [...current.filter(session => session.date !== date), optimistic].sort((a, b) => a.date.localeCompare(b.date))
      );
      workoutWrites.current = workoutWrites.current
        .then(() => api.put<WorkoutSession>(`/workouts/${date}`, input))
        .then(
          () => undefined,
          e => fail(e, "Nie udało się zapisać treningu")
        );
    },
    [fail]
  );

  const removeWorkout = useCallback(
    (date: string) => {
      setWorkouts(current => current.filter(session => session.date !== date));
      workoutWrites.current = workoutWrites.current
        .then(() => api.del(`/workouts/${date}`))
        .then(
          () => undefined,
          e => fail(e, "Nie udało się usunąć treningu")
        );
    },
    [fail]
  );

  const value = useMemo<JournalState>(
    () => ({
      todos,
      habits,
      log,
      notes,
      goals,
      events,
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
      toggleHabit,
      addNote,
      patchNote,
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
      todos,
      habits,
      log,
      notes,
      goals,
      events,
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
      toggleHabit,
      addNote,
      patchNote,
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

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useJournal(): JournalState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useJournal must be used inside JournalProvider");
  return ctx;
}

export const todayOf = () => currentDay();
