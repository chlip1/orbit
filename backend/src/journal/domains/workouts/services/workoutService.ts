import { NotFoundError } from "@/journal/common";
import type { WorkoutSession } from "@/journal/models";
import { PutWorkoutMapper } from "../mappers";
import { WorkoutRepository } from "../repositories";
import type { PutWorkoutRequestBody } from "../types";

export class WorkoutService {
  private readonly repository: WorkoutRepository;

  constructor(userId: string, repository?: WorkoutRepository) {
    this.repository = repository ?? new WorkoutRepository(userId);
  }

  async list(): Promise<{ sessions: WorkoutSession[] }> {
    const sessions = await this.repository.list();
    return { sessions: sessions.sort((left, right) => left.date.localeCompare(right.date)) };
  }

  async put(date: string, body: PutWorkoutRequestBody): Promise<WorkoutSession> {
    return this.repository.put(PutWorkoutMapper.toEntity(date, body));
  }

  async remove(date: string): Promise<void> {
    const removed = await this.repository.remove(date);
    if (!removed) throw new NotFoundError("Workout not found.");
  }
}
