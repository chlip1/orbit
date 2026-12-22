import type { z } from "zod";

/*
 * Dziennik oddaje klientowi komunikat walidacji w `errorMessage`, a aplikacja pokazuje go użytkownikowi.
 * Zod 4 zmienił domyślne komunikaty, więc odtwarzamy tu te z Zod 3 dla rodzajów błędów, które dają nasze schematy.
 * Komunikaty ustawione w samych schematach (refine, regex z opisem) mają pierwszeństwo przed tą mapą.
 */

type Issue = z.core.$ZodRawIssue;

/** Nazwa typu wartości z JSON-a tak, jak podawał ją Zod 3 w „received …”. */
function receivedOf(input: unknown): string {
  if (input === null) return "null";
  if (Array.isArray(input)) return "array";
  if (typeof input === "number") return Number.isNaN(input) ? "nan" : "number";
  return typeof input;
}

const listed = (values: readonly unknown[]) => values.map(value => `'${String(value)}'`).join(" | ");

/** Słowa komunikatów Zod 3 o rozmiarze: [włącznie, wyłącznie] dla dolnej i górnej granicy. */
const SIZE_WORDS = {
  string: {
    lead: "String must contain",
    unit: " character(s)",
    exact: "exactly",
    min: ["at least", "over"],
    max: ["at most", "under"],
  },
  array: {
    lead: "Array must contain",
    unit: " element(s)",
    exact: "exactly",
    min: ["at least", "more than"],
    max: ["at most", "less than"],
  },
  number: {
    lead: "Number must be",
    unit: "",
    exact: "exactly equal to",
    min: ["greater than or equal to", "greater than"],
    max: ["less than or equal to", "less than"],
  },
} as const;

const isSized = (origin: string): origin is keyof typeof SIZE_WORDS => Object.hasOwn(SIZE_WORDS, origin);

function sizeMessage(issue: Extract<Issue, { code: "too_small" | "too_big" }>): string | undefined {
  const origin: string = issue.origin === "int" ? "number" : issue.origin;
  if (!isSized(origin)) return undefined;
  const words = SIZE_WORDS[origin];
  const small = issue.code === "too_small";
  const [inclusive, exclusive] = small ? words.min : words.max;
  const how = issue.exact ? words.exact : issue.inclusive ? inclusive : exclusive;
  return `${words.lead} ${how} ${String(small ? issue.minimum : issue.maximum)}${words.unit}`;
}

export const legacyMessages: z.core.$ZodErrorMap = issue => {
  switch (issue.code) {
    case "invalid_type":
      if (issue.input === undefined) return "Required";
      if (issue.expected === "int") return "Expected integer, received float";
      return `Expected ${issue.expected}, received ${receivedOf(issue.input)}`;
    case "invalid_value": {
      if (issue.input === undefined) return "Required";
      const expected = listed(issue.values);
      if (typeof issue.input !== "string") return `Expected ${expected}, received ${receivedOf(issue.input)}`;
      return `Invalid enum value. Expected ${expected}, received '${issue.input}'`;
    }
    case "too_small":
    case "too_big":
      return sizeMessage(issue);
    case "invalid_format":
      if (issue.format === "regex") return "Invalid";
      if (issue.format === "datetime") return "Invalid datetime";
      if (issue.format === "uuid" || issue.format === "guid") return "Invalid uuid";
      return undefined;
    case "custom":
      return "Invalid input";
    default:
      return undefined;
  }
};

const isSafeIntegerBound = (issue: z.core.$ZodIssue) =>
  (issue.code === "too_big" || issue.code === "too_small") && issue.origin === "int";

const samePath = (left: z.core.$ZodIssue, right: z.core.$ZodIssue) =>
  left.path.length === right.path.length && left.path.every((key, index) => key === right.path[index]);

/**
 * Pierwszy błąd, jak w Zod 3. Zod 4 przed naszym `min`/`max` zgłasza jeszcze granicę bezpiecznej liczby całkowitej
 * (np. dla 1e21), której Zod 3 nie sprawdzał; wtedy bierzemy nasz błąd z tej samej ścieżki.
 */
export function firstIssue(issues: readonly z.core.$ZodIssue[]): z.core.$ZodIssue | undefined {
  const [first] = issues;
  if (!first || !isSafeIntegerBound(first)) return first;
  return issues.find(issue => !isSafeIntegerBound(issue) && samePath(issue, first)) ?? first;
}
