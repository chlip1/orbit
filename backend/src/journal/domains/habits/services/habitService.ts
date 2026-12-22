import { BadRequestError, ConflictError, NotFoundError, today } from "@/journal/common";
import type { Cadence, Habit } from "@/journal/models";
import { CreateHabitMapper, HabitLogMapper, PatchHabitMapper } from "../mappers";
import { HabitRepository } from "../repositories";
import type { CreateHabitRequestBody, PatchHabitRequestBody } from "../types";

function assertCustomHasDays(cadence: Cadence | string, days: readonly number[] | undefined): void {
  if (cadence === "custom" && (!days || days.length === 0)) {
    throw new BadRequestError('cadence "custom" requires a non-empty days array');
  }
}

export class HabitService {
  private readonly repository: HabitRepository;

  constructor(userId: string, repository?: HabitRepository) {
    this.repository = repository ?? new HabitRepository(userId);
  }

  async list(): Promise<{ habits: Habit[] }> {
    return { habits: await this.repository.list() };
  }

  async create(body: CreateHabitRequestBody): Promise<Habit> {
    assertCustomHasDays(body.cadence, body.days);
    return this.repository.create(CreateHabitMapper.toEntity(body));
  }

  async patch(id: string, body: PatchHabitRequestBody): Promise<Habit> {
    if (PatchHabitMapper.touchesRhythm(body) && body.cadence !== undefined) {
      assertCustomHasDays(body.cadence, body.days);
    }

    const versionFrom = body.from ?? today();

    return this.repository.mutate(id, habit => {
      const next = PatchHabitMapper.apply(habit, body, versionFrom);
      const appended = next.versions.find(version => version.from === versionFrom);
      if (PatchHabitMapper.touchesRhythm(body)) {
        assertCustomHasDays(appended?.cadence ?? "daily", appended?.days);
      }
      return next;
    });
  }

  async remove(id: string, force: boolean): Promise<void> {
    const existing = await this.repository.get(id);
    if (!existing) throw new NotFoundError("Habit not found.");

    const log = await this.repository.listLog();
    const touched = log.filter(item => item.habitIds.includes(id));

    if (touched.length > 0 && !force) {
      throw new ConflictError("Habit has log history. Repeat with ?force=true to delete it together with history.");
    }

    await this.repository.remove(id);
    for (const item of touched) await this.repository.detachHabit(item, id);
  }

  async log(): Promise<{ log: Record<string, string[]> }> {
    return { log: HabitLogMapper.toLog(await this.repository.listLog()) };
  }

  async putLog(date: string, habitIds: readonly string[]): Promise<{ date: string; habitIds: string[] }> {
    const unique = [...new Set(habitIds)];
    await this.repository.putLogDay(date, unique);
    return { date, habitIds: unique };
  }
}
