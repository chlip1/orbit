import { randomUUID } from "node:crypto";
import { nowIso, today } from "@/journal/common";
import { buildVersion, habitSchema, type Habit } from "@/journal/models";
import type { CreateHabitRequestBody } from "../types";

export class CreateHabitMapper {
  static toEntity(body: CreateHabitRequestBody): Habit {
    return habitSchema.parse({
      id: randomUUID(),
      name: body.name,
      versions: [buildVersion({ from: body.from ?? today(), cadence: body.cadence, days: body.days })],
      createdAt: nowIso(),
    });
  }
}
