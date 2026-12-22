import { randomUUID } from "node:crypto";
import { normalizeDays, nowIso } from "@/journal/common";
import { DEFAULT_DURATION_MIN, calendarEventSchema, type CalendarEvent } from "@/journal/models";
import type { CreateEventRequestBody } from "../types";

export class CreateEventMapper {
  static toEntity(body: CreateEventRequestBody): CalendarEvent {
    const days = body.days ? normalizeDays(body.days) : undefined;

    return calendarEventSchema.parse({
      id: randomUUID(),
      title: body.title,
      date: body.date,
      time: body.time,
      durationMin: body.durationMin ?? DEFAULT_DURATION_MIN,
      ...(body.repeat ? { repeat: body.repeat } : {}),
      ...(days && days.length > 0 ? { days } : {}),
      ...(body.until ? { until: body.until } : {}),
      createdAt: nowIso(),
    });
  }
}
