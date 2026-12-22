import { nowIso } from "@/journal/common";
import type { UpdateSpec } from "@/journal/common/dynamo";
import type { PatchNoteRequestBody } from "../types";

export class PatchNoteMapper {
  static toUpdateSpec(body: PatchNoteRequestBody): UpdateSpec {
    return { set: { text: body.text, updatedAt: nowIso() } };
  }
}
