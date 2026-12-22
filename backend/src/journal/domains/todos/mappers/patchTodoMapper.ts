import { nowIso } from "@/journal/common";
import type { UpdateSpec } from "@/journal/common/dynamo";
import type { PatchTodoRequestBody } from "../types";

export class PatchTodoMapper {
  static toUpdateSpec(body: PatchTodoRequestBody, options: { includeDone: boolean }): UpdateSpec {
    const set: Record<string, unknown> = {};
    const remove: string[] = [];

    if (body.text !== undefined) set.text = body.text;

    if (body.plannedFor !== undefined) {
      if (body.plannedFor === null) remove.push("plannedFor");
      else set.plannedFor = body.plannedFor;
    }

    if (body.repeat !== undefined) {
      if (body.repeat === null) remove.push("repeat");
      else set.repeat = body.repeat;
    }

    if (options.includeDone && body.done !== undefined) {
      set.done = body.done;
      if (body.done) set.doneAt = nowIso();
      else remove.push("doneAt");
    }

    return { set, remove };
  }

  static isEmpty(spec: UpdateSpec): boolean {
    return Object.keys(spec.set ?? {}).length === 0 && (spec.remove ?? []).length === 0;
  }
}
