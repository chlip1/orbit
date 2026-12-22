import { randomUUID } from "node:crypto";
import { mondayOf, nowIso } from "@/journal/common";
import { goalSchema, type Goal } from "@/journal/models";
import type { CreateGoalRequestBody } from "../types";

export class CreateGoalMapper {
  static toEntity(body: CreateGoalRequestBody): Goal {
    return goalSchema.parse({
      id: randomUUID(),
      week: mondayOf(body.week),
      text: body.text,
      done: false,
      createdAt: nowIso(),
    });
  }
}
