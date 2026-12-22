import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema, weekdaysSchema } from "@/journal/common";
import { durationSchema, eventRepeatSchema, timeSchema } from "@/journal/models";

export const createEventRequestBodySchema = z
  .object({
    title: nonEmptyTextSchema,
    date: isoDateSchema,
    time: timeSchema,
    durationMin: durationSchema.optional(),
    repeat: eventRepeatSchema.optional(),
    days: weekdaysSchema.optional(),
    until: isoDateSchema.optional(),
  })
  .refine(input => input.until === undefined || input.until >= input.date, {
    message: "until must not be earlier than date",
    path: ["until"],
  });

export type CreateEventRequestBody = z.output<typeof createEventRequestBodySchema>;
