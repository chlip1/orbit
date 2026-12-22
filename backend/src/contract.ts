import type { z } from "zod";
import type {
  BasketDraft,
  BlackjackAction,
  CalendarEvent,
  CasinoBet,
  CommentDraft,
  DisputeDraft,
  EventInput,
  EventPatch,
  ExerciseLog,
  ExpenseDraft,
  Goal,
  Habit,
  HabitInput,
  HabitPatch,
  HabitVersion,
  MemberPatch,
  NewUserDraft,
  NoteEntry,
  PaymentDraft,
  RaceBet,
  ResubmitDraft,
  Todo,
  TodoInput,
  TodoPatch,
  WheelBill,
  WheelSpin,
  WorkoutInput,
  WorkoutSession,
  WorkoutSet,
} from "@orbit/protocol";
import type { betInput, raceBetInput } from "./casino.js";
import type { bjActionInput, rocketBetInput, wheelSpinInput, WheelSpin as StoredWheelSpin } from "./games.js";
import type {
  calendarEventSchema,
  goalSchema,
  habitSchema,
  habitVersionSchema,
  noteEntrySchema,
  todoSchema,
} from "./journal/models/index.js";
import type { exerciseLogSchema, workoutSessionSchema, workoutSetSchema } from "./journal/models/index.js";
import type {
  createEventRequestBodySchema,
  patchEventRequestBodySchema,
} from "./journal/domains/events/types/requests/index.js";
import type {
  createGoalRequestBodySchema,
  patchGoalRequestBodySchema,
} from "./journal/domains/goals/types/requests/index.js";
import type {
  createHabitRequestBodySchema,
  patchHabitRequestBodySchema,
} from "./journal/domains/habits/types/requests/index.js";
import type {
  createTodoRequestBodySchema,
  patchTodoRequestBodySchema,
} from "./journal/domains/todos/types/requests/index.js";
import type { putWorkoutRequestBodySchema } from "./journal/domains/workouts/types/requests/index.js";
import type {
  basketInput,
  commentInput,
  disputeInput,
  expenseInput,
  memberPatch,
  newUserInput,
  paymentInput,
  resubmitInput,
} from "./model.js";

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Accepts<Schema extends z.ZodTypeAny, Sent> = [Sent] extends [z.input<Schema>] ? true : false;
type Sends<Schema extends z.ZodTypeAny, Promised> = Same<z.output<Schema>, Promised>;
type Holds<T extends true> = T;

export type LedgerContract = [
  Holds<Accepts<typeof expenseInput, ExpenseDraft>>,
  Holds<Accepts<typeof paymentInput, PaymentDraft>>,
  Holds<Accepts<typeof basketInput, BasketDraft>>,
  Holds<Accepts<typeof memberPatch, MemberPatch>>,
  Holds<Accepts<typeof commentInput, CommentDraft>>,
  Holds<Accepts<typeof disputeInput, DisputeDraft>>,
  Holds<Accepts<typeof newUserInput, NewUserDraft>>,
  Holds<Accepts<typeof resubmitInput, ResubmitDraft>>,
];

export type GamesContract = [
  Holds<Same<z.input<typeof betInput>, CasinoBet>>,
  Holds<Accepts<typeof raceBetInput, RaceBet>>,
  Holds<Accepts<typeof rocketBetInput, { amount: number; auto: number | null }>>,
  Holds<Accepts<typeof bjActionInput, { action: BlackjackAction }>>,
  Holds<Accepts<typeof wheelSpinInput, { question: string; participants: string[]; bill: WheelBill | null }>>,
  Holds<Same<StoredWheelSpin, WheelSpin>>,
];

export type JournalContract = [
  Holds<Sends<typeof todoSchema, Todo>>,
  Holds<Sends<typeof noteEntrySchema, NoteEntry>>,
  Holds<Sends<typeof habitSchema, Habit>>,
  Holds<Sends<typeof habitVersionSchema, HabitVersion>>,
  Holds<Sends<typeof goalSchema, Goal>>,
  Holds<Sends<typeof calendarEventSchema, CalendarEvent>>,
  Holds<Sends<typeof workoutSessionSchema, WorkoutSession>>,
  Holds<Sends<typeof exerciseLogSchema, ExerciseLog>>,
  Holds<Sends<typeof workoutSetSchema, WorkoutSet>>,
  Holds<Accepts<typeof createTodoRequestBodySchema, TodoInput>>,
  Holds<Accepts<typeof patchTodoRequestBodySchema, TodoPatch>>,
  Holds<Accepts<typeof createHabitRequestBodySchema, HabitInput>>,
  Holds<Accepts<typeof patchHabitRequestBodySchema, HabitPatch>>,
  Holds<Accepts<typeof createEventRequestBodySchema, EventInput>>,
  Holds<Accepts<typeof patchEventRequestBodySchema, EventPatch>>,
  Holds<Accepts<typeof createGoalRequestBodySchema, { week: string; text: string }>>,
  Holds<Accepts<typeof patchGoalRequestBodySchema, { text?: string; done?: boolean }>>,
  Holds<Accepts<typeof putWorkoutRequestBodySchema, WorkoutInput>>,
];
