import { normalizeDays } from "@/journal/common";
import type { UpdateSpec } from "@/journal/common/dynamo";
import type { PatchEventRequestBody } from "../types";

export class PatchEventMapper {
  static toUpdateSpec(body: PatchEventRequestBody): UpdateSpec {
    const set: Record<string, unknown> = {};
    const remove: string[] = [];

    if (body.title !== undefined) set.title = body.title;
    if (body.date !== undefined) set.date = body.date;
    if (body.time !== undefined) set.time = body.time;
    if (body.durationMin !== undefined) set.durationMin = body.durationMin;

    if (body.repeat !== undefined) {
      if (body.repeat === null) remove.push("repeat");
      else set.repeat = body.repeat;
    }

    if (body.days !== undefined) {
      if (body.days === null || body.days.length === 0) remove.push("days");
      else set.days = normalizeDays(body.days);
    }

    if (body.until !== undefined) {
      if (body.until === null) remove.push("until");
      else set.until = body.until;
    }

    return {
      set,
      remove,
      ...(body.skip !== undefined ? { add: { skip: new Set([body.skip]) } } : {}),
      ...(body.unskip !== undefined ? { deleteFrom: { skip: new Set([body.unskip]) } } : {}),
    };
  }

  static isEmpty(spec: UpdateSpec): boolean {
    return (
      Object.keys(spec.set ?? {}).length === 0 &&
      (spec.remove ?? []).length === 0 &&
      Object.keys(spec.add ?? {}).length === 0 &&
      Object.keys(spec.deleteFrom ?? {}).length === 0
    );
  }
}
