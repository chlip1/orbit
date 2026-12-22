import { NotFoundError } from "@/journal/common";
import type { CalendarEvent } from "@/journal/models";
import { CreateEventMapper, PatchEventMapper } from "../mappers";
import { EventRepository } from "../repositories";
import type { CreateEventRequestBody, PatchEventRequestBody } from "../types";

export class EventService {
  private readonly repository: EventRepository;

  constructor(userId: string, repository?: EventRepository) {
    this.repository = repository ?? new EventRepository(userId);
  }

  async list(): Promise<{ events: CalendarEvent[] }> {
    return { events: await this.repository.list() };
  }

  async create(body: CreateEventRequestBody): Promise<CalendarEvent> {
    return this.repository.create(CreateEventMapper.toEntity(body));
  }

  async patch(id: string, body: PatchEventRequestBody): Promise<CalendarEvent> {
    const spec = PatchEventMapper.toUpdateSpec(body);

    if (PatchEventMapper.isEmpty(spec)) {
      const existing = await this.repository.get(id);
      if (!existing) throw new NotFoundError("Event not found.");
      return existing;
    }

    const updated = await this.repository.update(id, spec);
    if (!updated) throw new NotFoundError("Event not found.");
    return updated;
  }

  async remove(id: string): Promise<void> {
    const removed = await this.repository.remove(id);
    if (!removed) throw new NotFoundError("Event not found.");
  }
}
