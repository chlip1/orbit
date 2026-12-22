export type Repeat = "daily" | "weekly" | "monthly";

export interface Todo {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
  doneAt?: string;
  plannedFor?: string;
  repeat?: Repeat;
}

export interface TodoInput {
  text: string;
  plannedFor?: string;
  repeat?: Repeat;
}

export interface TodoPatch {
  text?: string;
  done?: boolean;
  plannedFor?: string | null;
  repeat?: Repeat | null;
}

export interface NoteEntry {
  id: string;
  day: string;
  createdAt: string;
  updatedAt?: string;
  text: string;
}

export type Cadence = "daily" | "weekdays" | "custom";

export interface HabitVersion {
  from: string;
  cadence: Cadence;
  days?: number[];
}

export interface Habit {
  id: string;
  name: string;
  versions: HabitVersion[];
  createdAt: string;
  archivedFrom?: string;
}

export interface HabitInput {
  name: string;
  cadence: Cadence;
  days?: number[];
  from?: string;
}

export interface HabitPatch {
  name?: string;
  cadence?: Cadence;
  days?: number[];
  from?: string;
  archivedFrom?: string;
  restore?: boolean;
}

export type HabitLog = Record<string, string[]>;

export interface Goal {
  id: string;
  week: string;
  text: string;
  done: boolean;
  createdAt: string;
  doneAt?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  time: string;
  durationMin: number;
  repeat?: Repeat;
  days?: number[];
  until?: string;
  skip?: string[];
  createdAt: string;
}

export interface EventInput {
  title: string;
  date: string;
  time: string;
  durationMin?: number;
  repeat?: Repeat;
  days?: number[];
  until?: string;
}

export interface EventPatch {
  title?: string;
  date?: string;
  time?: string;
  durationMin?: number;
  repeat?: Repeat | null;
  days?: number[];
  until?: string | null;
  skip?: string;
  unskip?: string;
}

export type Feature = "workouts";

export interface WorkoutSet {
  kg: number;
  reps: number;
}

export interface ExerciseLog {
  exerciseId: string;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  date: string;
  plan: string;
  exercises: ExerciseLog[];
  updatedAt: string;
}

export interface WorkoutInput {
  plan: string;
  exercises: ExerciseLog[];
}
