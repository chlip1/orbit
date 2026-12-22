import { ConflictError } from "@/journal/common";
import { DynamoRepository, type UpdateSpec } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, goalKey } from "@/journal/common/dynamo";
import type { Goal } from "@/journal/models";
import type { GoalItem } from "../types";

export class GoalRepository extends DynamoRepository {
  async listItems(week?: string): Promise<GoalItem[]> {
    const prefix = week ? `${SORT_KEY_PREFIX.goal}${week}#` : SORT_KEY_PREFIX.goal;
    return this.queryPrefix<GoalItem>(prefix);
  }

  async list(week?: string): Promise<Goal[]> {
    const items = await this.listItems(week);
    return items
      .map(item => this.strip<Goal>(item))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async findById(id: string): Promise<{ goal: Goal; sortKey: string } | null> {
    const items = await this.listItems();
    const item = items.find(candidate => candidate.id === id);
    return item ? { goal: this.strip<Goal>(item), sortKey: item.SK } : null;
  }

  async create(goal: Goal): Promise<Goal> {
    const stored = await this.putNew({ ...goal, SK: goalKey(goal.week, goal.id) });
    if (!stored) throw new ConflictError("Goal already exists.");
    return goal;
  }

  async update(sortKey: string, spec: UpdateSpec): Promise<Goal | null> {
    const item = await this.updateItem<GoalItem>(sortKey, spec);
    return item ? this.strip<Goal>(item) : null;
  }

  async remove(sortKey: string): Promise<boolean> {
    return this.deleteItem(sortKey);
  }
}
