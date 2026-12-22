import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, nonEmptyTextSchema, weekdaysSchema } from "@/journal/common";
import { eventRepeatSchema } from "./eventRepeat";
import { durationSchema, timeSchema } from "./eventTime";

export const calendarEventSchema = z.object({
  id: z.guid(),
  title: nonEmptyTextSchema,
  date: isoDateSchema,
  time: timeSchema,
  durationMin: durationSchema,
  repeat: eventRepeatSchema.optional(),
  days: weekdaysSchema.optional(),
  until: isoDateSchema.optional(),
  skip: z.array(isoDateSchema).optional(),
  createdAt: isoDateTimeSchema,
});

export type CalendarEvent = z.output<typeof calendarEventSchema>;
