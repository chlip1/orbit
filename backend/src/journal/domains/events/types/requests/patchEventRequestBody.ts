import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema, weekdaysSchema } from "@/journal/common";
import { durationSchema, eventRepeatSchema, timeSchema } from "@/journal/models";

export const patchEventRequestBodySchema = z
  .object({
    title: nonEmptyTextSchema.optional(),
    date: isoDateSchema.optional(),
    time: timeSchema.optional(),
    durationMin: durationSchema.optional(),
    repeat: eventRepeatSchema.nullish(),
    days: weekdaysSchema.nullish(),
    until: isoDateSchema.nullish(),
    skip: isoDateSchema.optional(),
    unskip: isoDateSchema.optional(),
  })
  .refine(input => !(input.skip !== undefined && input.unskip !== undefined), {
    message: "skip and unskip are mutually exclusive",
    path: ["skip"],
  })
  .refine(input => typeof input.until !== "string" || input.date === undefined || input.until >= input.date, {
    message: "until must not be earlier than date",
    path: ["until"],
  });

export type PatchEventRequestBody = z.output<typeof patchEventRequestBodySchema>;
