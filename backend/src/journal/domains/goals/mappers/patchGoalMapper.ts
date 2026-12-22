import { nowIso } from "@/journal/common";
import type { UpdateSpec } from "@/journal/common/dynamo";
import type { PatchGoalRequestBody } from "../types";

export class PatchGoalMapper {
  static toUpdateSpec(body: PatchGoalRequestBody): UpdateSpec {
    const set: Record<string, unknown> = {};
    const remove: string[] = [];

    if (body.text !== undefined) set.text = body.text;

    if (body.done !== undefined) {
      set.done = body.done;
      if (body.done) set.doneAt = nowIso();
      else remove.push("doneAt");
    }

    return { set, remove };
  }
}
