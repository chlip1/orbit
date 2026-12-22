import { NotFoundError } from "@/journal/common";
import { mondayOf } from "@/journal/common";
import type { Goal } from "@/journal/models";
import { CreateGoalMapper, PatchGoalMapper } from "../mappers";
import { GoalRepository } from "../repositories";
import type { CreateGoalRequestBody, ListGoalsQueryParams, PatchGoalRequestBody } from "../types";

export class GoalService {
  private readonly repository: GoalRepository;

  constructor(userId: string, repository?: GoalRepository) {
    this.repository = repository ?? new GoalRepository(userId);
  }

  async list(query: ListGoalsQueryParams): Promise<{ goals: Goal[] }> {
    return { goals: await this.repository.list(query.week ? mondayOf(query.week) : undefined) };
  }

  async create(body: CreateGoalRequestBody): Promise<Goal> {
    return this.repository.create(CreateGoalMapper.toEntity(body));
  }

  async patch(id: string, body: PatchGoalRequestBody): Promise<Goal> {
    const found = await this.locate(id);

    const spec = PatchGoalMapper.toUpdateSpec(body);
    if (Object.keys(spec.set ?? {}).length === 0 && (spec.remove ?? []).length === 0) return found.goal;

    const updated = await this.repository.update(found.sortKey, spec);
    if (!updated) throw new NotFoundError("Goal not found.");
    return updated;
  }

  async remove(id: string): Promise<void> {
    const found = await this.locate(id);
    const removed = await this.repository.remove(found.sortKey);
    if (!removed) throw new NotFoundError("Goal not found.");
  }

  private async locate(id: string) {
    const found = await this.repository.findById(id);
    if (!found) throw new NotFoundError("Goal not found.");
    return found;
  }
}
