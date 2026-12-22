import { describe, expect, it } from "vitest";
import { betInput, grantInput, raceBetInput } from "./casino.js";
import { rocketBetInput, wheelSpinInput } from "./games.js";
import { parse } from "./journal/common/utils/zod/parse.js";
import {
  createEventRequestBodySchema,
  patchEventRequestBodySchema,
} from "./journal/domains/events/types/requests/index.js";
import { createGoalRequestBodySchema } from "./journal/domains/goals/types/requests/index.js";
import {
  createHabitRequestBodySchema,
  patchHabitRequestBodySchema,
  putHabitLogRequestBodySchema,
} from "./journal/domains/habits/types/requests/index.js";
import {
  createTodoRequestBodySchema,
  patchTodoRequestBodySchema,
} from "./journal/domains/todos/types/requests/index.js";
import { putWorkoutRequestBodySchema } from "./journal/domains/workouts/types/requests/index.js";
import { goalSchema, todoSchema } from "./journal/models/index.js";
import { overridesSchema } from "./migration/config.js";
import { basketInput, commentInput, expenseInput, memberPatch, newUserInput, paymentInput } from "./model.js";

/*
 * Granice walidacji wejścia. Oczekiwane wartości pochodzą z zachowania sprzed Zod 4: komunikaty dziennika trafiają
 * do użytkownika w `errorMessage`, a księga i gry odpowiadają tylko kodem `invalid_input`, więc liczy się tam samo
 * przyjęcie albo odrzucenie danych.
 */

const rejection = (schema: Parameters<typeof parse>[0], input: unknown) => {
  try {
    parse(schema, input);
  } catch (error) {
    return { status: (error as { statusCode: number }).statusCode, message: (error as Error).message };
  }
  throw new Error("expected a rejection");
};

describe("journal error messages", () => {
  it.each([
    [createTodoRequestBodySchema, undefined, "Required"],
    [createTodoRequestBodySchema, null, "Expected object, received null"],
    [createTodoRequestBodySchema, [], "Expected object, received array"],
    [createTodoRequestBodySchema, {}, "text: Required"],
    [createTodoRequestBodySchema, { text: "" }, "text: String must contain at least 1 character(s)"],
    [createTodoRequestBodySchema, { text: "   " }, "text: String must contain at least 1 character(s)"],
    [createTodoRequestBodySchema, { text: 5 }, "text: Expected string, received number"],
    [createTodoRequestBodySchema, { text: null }, "text: Expected string, received null"],
    [
      createTodoRequestBodySchema,
      { text: "x", repeat: "yearly" },
      "repeat: Invalid enum value. Expected 'daily' | 'weekly' | 'monthly', received 'yearly'",
    ],
    [
      createTodoRequestBodySchema,
      { text: "x", repeat: 1 },
      "repeat: Expected 'daily' | 'weekly' | 'monthly', received number",
    ],
    [
      createTodoRequestBodySchema,
      { text: "x", plannedFor: "2026-02-30" },
      "plannedFor: expected an ISO date (YYYY-MM-DD)",
    ],
    [patchTodoRequestBodySchema, { done: "yes" }, "done: Expected boolean, received string"],
    [createGoalRequestBodySchema, { text: "x" }, "week: Required"],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "hourly" },
      "cadence: Invalid enum value. Expected 'daily' | 'weekdays' | 'custom', received 'hourly'",
    ],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "custom", days: [7] },
      "days.0: Number must be less than or equal to 6",
    ],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "custom", days: [-1] },
      "days.0: Number must be greater than or equal to 0",
    ],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "custom", days: [1.5] },
      "days.0: Expected integer, received float",
    ],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "custom", days: [1e21] },
      "days.0: Number must be less than or equal to 6",
    ],
    [
      createHabitRequestBodySchema,
      { name: "x", cadence: "custom", days: "1" },
      "days: Expected array, received string",
    ],
    [
      patchHabitRequestBodySchema,
      { restore: true, archivedFrom: "2026-12-22" },
      "restore: restore and archivedFrom are mutually exclusive",
    ],
    [
      patchHabitRequestBodySchema,
      { name: "", restore: true, archivedFrom: "2026-12-22" },
      "name: String must contain at least 1 character(s)",
    ],
    [putHabitLogRequestBodySchema, { habitIds: [""] }, "habitIds.0: String must contain at least 1 character(s)"],
    [createEventRequestBodySchema, { title: "x", date: "2026-12-22", time: "9:00" }, "time: expected a time in HH:MM"],
    [
      createEventRequestBodySchema,
      { title: "x", date: "2026-12-22", time: "24:00" },
      "time: expected a valid time in HH:MM",
    ],
    [
      createEventRequestBodySchema,
      { title: "x", date: "2026-12-22", time: "09:00", durationMin: 0 },
      "durationMin: Number must be greater than or equal to 1",
    ],
    [
      createEventRequestBodySchema,
      { title: "x", date: "2026-12-22", time: "09:00", durationMin: 1441 },
      "durationMin: Number must be less than or equal to 1440",
    ],
    [
      createEventRequestBodySchema,
      { title: "x", date: "2026-12-22", time: "09:00", until: "2026-12-21" },
      "until: until must not be earlier than date",
    ],
    [
      patchEventRequestBodySchema,
      { skip: "2026-12-22", unskip: "2026-12-23" },
      "skip: skip and unskip are mutually exclusive",
    ],
    [
      putWorkoutRequestBodySchema,
      { plan: "a".repeat(65), exercises: [] },
      "plan: String must contain at most 64 character(s)",
    ],
    [
      putWorkoutRequestBodySchema,
      { plan: "a", exercises: Array(41).fill({ exerciseId: "x", sets: [] }) },
      "exercises: Array must contain at most 40 element(s)",
    ],
    [
      putWorkoutRequestBodySchema,
      { plan: "a", exercises: [{ exerciseId: "x", sets: [{ kg: -1, reps: 1 }] }] },
      "exercises.0.sets.0.kg: Number must be greater than or equal to 0",
    ],
    [
      putWorkoutRequestBodySchema,
      { plan: "a", exercises: [{ exerciseId: "x", sets: [{ kg: 1, reps: 2.5 }] }] },
      "exercises.0.sets.0.reps: Expected integer, received float",
    ],
  ])("%#: rejects with the same message", (schema, input, message) => {
    expect(rejection(schema, input)).toEqual({ status: 400, message });
  });

  it("trims text and keeps optional fields absent", () => {
    expect(parse(createTodoRequestBodySchema, { text: "  kup mleko  ", extra: 1 })).toEqual({ text: "kup mleko" });
    expect(parse(patchTodoRequestBodySchema, { plannedFor: null, repeat: null })).toEqual({
      plannedFor: null,
      repeat: null,
    });
    expect(parse(patchTodoRequestBodySchema, {})).toEqual({});
  });
});

describe("journal entities", () => {
  const goal = { week: "2026-12-21", text: "Cel", done: false, createdAt: "2026-12-22T10:00:00.000Z" };

  it.each([
    ["3f0e8c1a-5b2d-4c7e-9a11-2b3c4d5e6f70", true],
    ["12345678-1234-1234-1234-123456789abc", true],
    ["00000000-0000-0000-0000-000000000000", true],
    ["3f0e8c1a5b2d4c7e9a112b3c4d5e6f70", false],
  ])("id %s accepted: %s", (id, accepted) => {
    expect(goalSchema.safeParse({ ...goal, id }).success).toBe(accepted);
  });

  it.each([
    ["2026-12-22T10:00:00.000Z", true],
    ["2026-12-22T10:00:00Z", true],
    ["2026-12-22T10:00Z", true],
    ["2026-12-22T10:00:00.123456789Z", true],
    ["2026-12-22T10:00:00+01:00", false],
    ["2026-12-22T10:00:00", false],
    ["2026-12-22", false],
  ])("createdAt %s accepted: %s", (createdAt, accepted) => {
    const todo = { id: "3f0e8c1a-5b2d-4c7e-9a11-2b3c4d5e6f70", text: "T", done: false, createdAt };
    expect(todoSchema.safeParse(todo).success).toBe(accepted);
  });
});

describe("ledger and games input", () => {
  const ID = "abcd-1234";
  const RECEIPT = "media/receipts/abcd-1234/ff00-aa11.jpg";
  const expense = {
    title: "Pizza",
    amountCents: 12345,
    payerId: ID,
    date: "2026-12-22",
    category: "food",
    splitMode: "equal",
    shares: [{ memberId: ID, amountCents: 0 }],
    receiptKey: RECEIPT,
  };

  it.each([
    [1, true],
    [100_000_000, true],
    [0, false],
    [-1, false],
    [1.5, false],
    [100_000_001, false],
    [1e21, false],
    ["100", false],
    [null, false],
  ])("expense amount in grosze %s accepted: %s", (amountCents, accepted) => {
    expect(expenseInput.safeParse({ ...expense, amountCents }).success).toBe(accepted);
  });

  it.each([
    ["abcd1234", true],
    ["a".repeat(40), true],
    ["abcd123", false],
    ["a".repeat(41), false],
    ["ABCD1234", false],
    ["abcd_1234", false],
    ["", false],
  ])("member id %s accepted: %s", (payerId, accepted) => {
    expect(expenseInput.safeParse({ ...expense, payerId }).success).toBe(accepted);
  });

  it.each([
    [RECEIPT, true],
    ["media/receipts/ABCD/x.jpg", false],
    ["media/receipts/a/b.jpeg", false],
    ["/media/receipts/a/b.jpg", false],
  ])("receipt key %s accepted: %s", (receiptKey, accepted) => {
    expect(expenseInput.safeParse({ ...expense, receiptKey }).success).toBe(accepted);
  });

  it("keeps the parsed shape: trimmed title, no unknown keys, optional basket", () => {
    expect(expenseInput.parse({ ...expense, title: "  Pizza ", extra: true })).toEqual({ ...expense, title: "Pizza" });
    expect(expenseInput.parse({ ...expense, basketId: null }).basketId).toBeNull();
    expect(expenseInput.safeParse({ ...expense, shares: [] }).success).toBe(false);
    expect(expenseInput.safeParse({ ...expense, category: "rent" }).success).toBe(false);
  });

  it("validates the other ledger inputs at their bounds", () => {
    expect(paymentInput.safeParse({ fromId: ID, toId: ID, amountCents: 1, date: "2026-12-22" }).success).toBe(true);
    expect(paymentInput.safeParse({ fromId: ID, toId: ID, amountCents: 0, date: "2026-12-22" }).success).toBe(false);
    expect(paymentInput.safeParse({ fromId: ID, toId: ID, amountCents: 1, date: "22.12.2026" }).success).toBe(false);
    expect(basketInput.safeParse({ name: "Narty", memberIds: [ID] }).success).toBe(false);
    expect(basketInput.safeParse({ name: " ", memberIds: [ID, ID] }).success).toBe(false);
    expect(memberPatch.parse({})).toEqual({});
    expect(memberPatch.parse({ photoKey: null })).toEqual({ photoKey: null });
    expect(newUserInput.parse({ login: "  Ala.Kot_1 ", name: " Ala " })).toEqual({ login: "ala.kot_1", name: "Ala" });
    expect(newUserInput.safeParse({ login: "a", name: "Ala" }).success).toBe(false);
    expect(commentInput.safeParse({ subjectKind: "expense", subjectId: ID, text: "" }).success).toBe(false);
  });

  it("validates game bets", () => {
    expect(raceBetInput.parse({ runnerId: "abcd1234", amount: 3 })).toEqual({
      runnerId: "abcd1234",
      amount: 3,
      kind: "win",
    });
    expect(raceBetInput.safeParse({ runnerId: "abcd1234", amount: 3, kind: null }).success).toBe(false);
    expect(grantInput.safeParse({ memberId: "abcd1234", amount: 0 }).success).toBe(false);
    expect(grantInput.safeParse({ memberId: "abcd1234", amount: -1_000_000 }).success).toBe(true);
    expect(betInput.safeParse({ type: "straight", value: 37, amount: 1 }).success).toBe(false);
    expect(betInput.safeParse({ type: "numbers", numbers: [1], amount: 1 }).success).toBe(false);
    expect(rocketBetInput.parse({ amount: 0 })).toEqual({ amount: 0 });
    expect(rocketBetInput.safeParse({ amount: 1, auto: 1.009 }).success).toBe(false);
    expect(wheelSpinInput.parse({ question: " Kto? ", participants: ["abcd1234", "efgh5678"], bill: null })).toEqual({
      question: "Kto?",
      participants: ["abcd1234", "efgh5678"],
      bill: null,
    });
  });

  it("fills migration overrides with empty maps", () => {
    expect(overridesSchema.parse({})).toEqual({ ledger: {}, journal: {} });
    expect(overridesSchema.safeParse({ ledger: { a: 1 } }).success).toBe(false);
  });
});
