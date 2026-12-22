import { ConflictError } from "@/journal/common";
import { DynamoRepository, type UpdateSpec } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, eventKey } from "@/journal/common/dynamo";
import type { CalendarEvent } from "@/journal/models";
import type { CalendarEventItem } from "../types";

export class EventRepository extends DynamoRepository {
  async list(): Promise<CalendarEvent[]> {
    const items = await this.queryPrefix<CalendarEventItem>(SORT_KEY_PREFIX.event);
    return items
      .map(item => this.toEvent(item))
      .sort((left, right) => `${left.date}T${left.time}`.localeCompare(`${right.date}T${right.time}`));
  }

  async get(id: string): Promise<CalendarEvent | null> {
    const item = await this.getItem<CalendarEventItem>(eventKey(id));
    return item ? this.toEvent(item) : null;
  }

  async create(event: CalendarEvent): Promise<CalendarEvent> {
    const stored = await this.putNew({ ...event, SK: eventKey(event.id) });
    if (!stored) throw new ConflictError("Event already exists.");
    return event;
  }

  async update(id: string, spec: UpdateSpec): Promise<CalendarEvent | null> {
    const item = await this.updateItem<CalendarEventItem>(eventKey(id), spec);
    return item ? this.toEvent(item) : null;
  }

  async remove(id: string): Promise<boolean> {
    return this.deleteItem(eventKey(id));
  }

  private toEvent(item: CalendarEventItem): CalendarEvent {
    const { skip, ...rest } = this.strip<CalendarEventItem>(item);
    const skipped = skip ? [...skip].sort() : undefined;
    return skipped && skipped.length > 0 ? { ...rest, skip: skipped } : rest;
  }
}
