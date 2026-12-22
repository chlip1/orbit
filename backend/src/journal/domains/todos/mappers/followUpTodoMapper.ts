import { createHash } from "node:crypto";
import { nowIso, today } from "@/journal/common";
import { advancePlan, todoSchema, type Todo } from "@/journal/models";

export class FollowUpTodoMapper {
  static idFor(closedId: string): string {
    const hex = createHash("sha256").update(`follow-up:${closedId}`).digest("hex");
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
  }

  static toEntity(closed: Todo): Todo | null {
    if (!closed.repeat) return null;

    return todoSchema.parse({
      id: FollowUpTodoMapper.idFor(closed.id),
      text: closed.text,
      done: false,
      createdAt: nowIso(),
      plannedFor: advancePlan(closed.plannedFor ?? today(), closed.repeat),
      repeat: closed.repeat,
    });
  }

  static isUntouched(closed: Todo, followUp: Todo): boolean {
    if (!closed.repeat || followUp.done) return false;
    if (followUp.text !== closed.text || followUp.repeat !== closed.repeat) return false;
    return !closed.plannedFor || followUp.plannedFor === advancePlan(closed.plannedFor, closed.repeat);
  }
}
