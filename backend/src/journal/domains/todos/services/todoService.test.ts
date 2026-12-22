import { describe, expect, it } from "vitest";
import type { UpdateSpec } from "@/journal/common/dynamo";
import type { Todo } from "@/journal/models";
import { type TodoRepository } from "../repositories";
import { TodoService } from "./todoService";

class FakeTodoRepository {
  readonly created: Todo[] = [];
  updates: { id: string; spec: UpdateSpec; onlyWhenOpen: boolean }[] = [];

  constructor(private items: Todo[] = []) {}

  async list(): Promise<Todo[]> {
    return this.items;
  }

  async get(id: string): Promise<Todo | null> {
    return this.items.find(item => item.id === id) ?? null;
  }

  async create(todo: Todo): Promise<Todo> {
    this.created.push(todo);
    this.items = [...this.items, todo];
    return todo;
  }

  async update(id: string, spec: UpdateSpec, options: { onlyWhenOpen?: boolean } = {}): Promise<Todo | null> {
    this.updates.push({ id, spec, onlyWhenOpen: options.onlyWhenOpen === true });
    const current = this.items.find(item => item.id === id);
    if (!current) return null;
    if (options.onlyWhenOpen && current.done) return null;
    const next = { ...current, ...(spec.set as Partial<Todo>) };
    for (const attribute of spec.remove ?? []) delete (next as Record<string, unknown>)[attribute];
    this.items = this.items.map(item => (item.id === id ? next : item));
    return next;
  }

  async remove(id: string): Promise<boolean> {
    const existed = this.items.some(item => item.id === id);
    this.items = this.items.filter(item => item.id !== id);
    return existed;
  }
}

const serviceWith = (items: Todo[]) => {
  const repository = new FakeTodoRepository(items);
  return { repository, service: new TodoService("u1", repository as unknown as TodoRepository) };
};

const todo = (overrides: Partial<Todo> = {}): Todo => ({
  id: "t1",
  text: "Water the plants",
  done: false,
  createdAt: "2026-08-20T08:00:00.000Z",
  ...overrides,
});

describe("closing a todo", () => {
  it("spawns the next occurrence of a recurring task", async () => {
    const { repository, service } = serviceWith([todo({ repeat: "weekly", plannedFor: "2026-08-20" })]);

    await service.patch("t1", { done: true });

    expect(repository.created).toHaveLength(1);
    expect(repository.created[0]).toMatchObject({
      text: "Water the plants",
      repeat: "weekly",
      plannedFor: "2026-08-27",
      done: false,
    });
    expect(repository.created[0]?.id).not.toBe("t1");
  });

  it("spawns nothing for a one-off task", async () => {
    const { repository, service } = serviceWith([todo({ plannedFor: "2026-08-20" })]);

    await service.patch("t1", { done: true });

    expect(repository.created).toHaveLength(0);
  });

  it("does not spawn a second follow-up when the task was already closed", async () => {
    const { repository, service } = serviceWith([
      todo({ repeat: "daily", plannedFor: "2026-08-20", done: true, doneAt: "2026-08-20T10:00:00.000Z" }),
    ]);

    await service.patch("t1", { done: true });

    expect(repository.created).toHaveLength(0);
    expect(repository.updates[0]?.onlyWhenOpen).toBe(true);
  });

  it("guards the closing write so two devices cannot both spawn a follow-up", async () => {
    const { repository, service } = serviceWith([todo({ repeat: "monthly", plannedFor: "2026-08-31" })]);

    await service.patch("t1", { done: true });

    expect(repository.updates[0]?.onlyWhenOpen).toBe(true);
    expect(repository.created[0]?.plannedFor).toBe("2026-09-30");
  });
});

describe("reopening a todo", () => {
  const recurring = () => serviceWith([todo({ repeat: "weekly", plannedFor: "2026-08-20" })]);

  it("takes back the follow-up that closing it created", async () => {
    const { service } = recurring();

    await service.patch("t1", { done: true });
    expect((await service.list()).todos).toHaveLength(2);
    await service.patch("t1", { done: false });

    expect((await service.list()).todos).toMatchObject([{ id: "t1", done: false }]);
  });

  it("creates the follow-up again when the task is closed again", async () => {
    const { service } = recurring();

    await service.patch("t1", { done: true });
    await service.patch("t1", { done: false });
    await service.patch("t1", { done: true });

    expect((await service.list()).todos.filter(item => !item.done)).toMatchObject([{ plannedFor: "2026-08-27" }]);
  });

  it("keeps a follow-up that was changed or closed in the meantime", async () => {
    const edited = recurring();
    await edited.service.patch("t1", { done: true });
    await edited.service.patch(edited.repository.created[0]!.id, { text: "Water the garden" });
    await edited.service.patch("t1", { done: false });
    expect((await edited.service.list()).todos).toHaveLength(2);

    const closed = recurring();
    await closed.service.patch("t1", { done: true });
    await closed.service.patch(closed.repository.created[0]!.id, { done: true });
    await closed.service.patch("t1", { done: false });
    await closed.service.patch("t1", { done: true });
    expect((await closed.service.list()).todos.filter(item => item.plannedFor === "2026-08-27")).toHaveLength(1);
  });

  it("answers 404 for a task that is not there", async () => {
    const { service } = serviceWith([]);
    await expect(service.patch("t1", { done: false })).rejects.toThrow("Todo not found.");
  });
});

describe("patching a todo", () => {
  it("removes the plan when plannedFor is cleared", async () => {
    const { repository, service } = serviceWith([todo({ plannedFor: "2026-08-20" })]);

    const patched = await service.patch("t1", { plannedFor: null });

    expect(patched.plannedFor).toBeUndefined();
    expect(repository.updates[0]?.spec.remove).toContain("plannedFor");
  });

  it("returns the task untouched when the patch is empty", async () => {
    const { repository, service } = serviceWith([todo()]);

    const patched = await service.patch("t1", {});

    expect(patched.id).toBe("t1");
    expect(repository.updates).toHaveLength(0);
  });
});
