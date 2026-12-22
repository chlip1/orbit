import { randomUUID } from "node:crypto";
import { nowIso, today } from "@/journal/common";
import { advancePlan, todoSchema, type Todo } from "@/journal/models";

export class FollowUpTodoMapper {
  static toEntity(closed: Todo): Todo | null {
    if (!closed.repeat) return null;

    return todoSchema.parse({
      id: randomUUID(),
      text: closed.text,
      done: false,
      createdAt: nowIso(),
      plannedFor: advancePlan(closed.plannedFor ?? today(), closed.repeat),
      repeat: closed.repeat,
    });
  }
}
