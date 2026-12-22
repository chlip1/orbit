import { upsertVersion, type Habit } from "@/journal/models";
import type { PatchHabitRequestBody } from "../types";

export class PatchHabitMapper {
  static touchesRhythm(body: PatchHabitRequestBody): boolean {
    return body.cadence !== undefined || body.days !== undefined;
  }

  static apply(habit: Habit, body: PatchHabitRequestBody, versionFrom: string): Habit {
    const next: Habit = { ...habit, versions: habit.versions };

    if (body.name !== undefined) next.name = body.name;

    if (PatchHabitMapper.touchesRhythm(body)) {
      next.versions = upsertVersion(habit.versions, {
        from: versionFrom,
        ...(body.cadence !== undefined ? { cadence: body.cadence } : {}),
        ...(body.days !== undefined ? { days: body.days } : {}),
      });
    }

    if (body.restore === true) {
      delete next.archivedFrom;
    } else if (body.archivedFrom !== undefined) {
      if (body.archivedFrom === null) delete next.archivedFrom;
      else next.archivedFrom = body.archivedFrom;
    }

    return next;
  }
}
