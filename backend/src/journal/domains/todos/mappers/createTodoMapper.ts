import { randomUUID } from "node:crypto";
import { nowIso } from "@/journal/common";
import { todoSchema, type Todo } from "@/journal/models";
import type { CreateTodoRequestBody } from "../types";

export class CreateTodoMapper {
  static toEntity(body: CreateTodoRequestBody): Todo {
    return todoSchema.parse({
      id: randomUUID(),
      text: body.text,
      done: false,
      createdAt: nowIso(),
      ...(body.plannedFor ? { plannedFor: body.plannedFor } : {}),
      ...(body.repeat ? { repeat: body.repeat } : {}),
    });
  }
}
