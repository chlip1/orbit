import { DynamoRepository } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, workoutKey } from "@/journal/common/dynamo";
import type { WorkoutSession } from "@/journal/models";
import type { WorkoutSessionItem } from "../types";

export class WorkoutRepository extends DynamoRepository {
  async list(): Promise<WorkoutSession[]> {
    const items = await this.queryPrefix<WorkoutSessionItem>(SORT_KEY_PREFIX.workout);
    return items.map(item => this.strip<WorkoutSession>(item));
  }

  async put(session: WorkoutSession): Promise<WorkoutSession> {
    await this.putItem({ ...session, SK: workoutKey(session.date) });
    return session;
  }

  async remove(date: string): Promise<boolean> {
    return this.deleteItem(workoutKey(date));
  }
}
