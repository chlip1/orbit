import type { z } from "zod";
import { BadRequestError } from "../../errors";
import { firstIssue, legacyMessages } from "./legacyMessages";

export function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input, { error: legacyMessages });
  if (result.success) return result.data;
  const issue = firstIssue(result.error.issues);
  const path = issue?.path.join(".");
  const message = issue?.message ?? "invalid payload";
  throw new BadRequestError(path ? `${path}: ${message}` : message);
}
