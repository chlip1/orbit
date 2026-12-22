import { NotFoundError } from "@/journal/common";
import type { Todo } from "@/journal/models";
import { CreateTodoMapper, FollowUpTodoMapper, PatchTodoMapper } from "../mappers";
import { TodoRepository } from "../repositories";
import type { CreateTodoRequestBody, PatchTodoRequestBody } from "../types";

export class TodoService {
  private readonly repository: TodoRepository;

  constructor(userId: string, repository?: TodoRepository) {
    this.repository = repository ?? new TodoRepository(userId);
  }

  async list(): Promise<{ todos: Todo[] }> {
    return { todos: await this.repository.list() };
  }

  async create(body: CreateTodoRequestBody): Promise<Todo> {
    return this.repository.create(CreateTodoMapper.toEntity(body));
  }

  async patch(id: string, body: PatchTodoRequestBody): Promise<Todo> {
    if (body.done === true) return this.close(id, body);
    if (body.done === false) return this.reopen(id, body);

    const spec = PatchTodoMapper.toUpdateSpec(body, { includeDone: true });
    if (PatchTodoMapper.isEmpty(spec)) return this.require(id);

    const updated = await this.repository.update(id, spec);
    if (!updated) throw new NotFoundError("Todo not found.");
    return updated;
  }

  async remove(id: string): Promise<void> {
    const removed = await this.repository.remove(id);
    if (!removed) throw new NotFoundError("Todo not found.");
  }

  private async close(id: string, body: PatchTodoRequestBody): Promise<Todo> {
    const closed = await this.repository.update(id, PatchTodoMapper.toUpdateSpec(body, { includeDone: true }), {
      onlyWhenOpen: true,
    });

    if (closed) {
      const followUp = FollowUpTodoMapper.toEntity(closed);
      if (followUp && !(await this.repository.get(followUp.id))) await this.repository.create(followUp);
      return closed;
    }

    const existing = await this.require(id);
    const remainder = PatchTodoMapper.toUpdateSpec(body, { includeDone: false });
    if (PatchTodoMapper.isEmpty(remainder)) return existing;

    const updated = await this.repository.update(id, remainder);
    if (!updated) throw new NotFoundError("Todo not found.");
    return updated;
  }

  private async reopen(id: string, body: PatchTodoRequestBody): Promise<Todo> {
    const before = await this.require(id);
    const updated = await this.repository.update(id, PatchTodoMapper.toUpdateSpec(body, { includeDone: true }));
    if (!updated) throw new NotFoundError("Todo not found.");

    if (before.done && before.repeat) {
      const followUp = await this.repository.get(FollowUpTodoMapper.idFor(id));
      if (followUp && FollowUpTodoMapper.isUntouched(before, followUp)) await this.repository.remove(followUp.id);
    }
    return updated;
  }

  private async require(id: string): Promise<Todo> {
    const existing = await this.repository.get(id);
    if (!existing) throw new NotFoundError("Todo not found.");
    return existing;
  }
}
