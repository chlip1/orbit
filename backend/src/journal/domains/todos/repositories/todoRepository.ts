import { ConflictError } from "@/journal/common";
import { DynamoRepository, type UpdateSpec } from "@/journal/common/dynamo";
import { SORT_KEY_PREFIX, todoKey } from "@/journal/common/dynamo";
import type { Todo } from "@/journal/models";
import type { TodoItem } from "../types";

export class TodoRepository extends DynamoRepository {
  async list(): Promise<Todo[]> {
    const items = await this.queryPrefix<TodoItem>(SORT_KEY_PREFIX.todo);
    return items
      .map(item => this.strip<Todo>(item))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  async get(id: string): Promise<Todo | null> {
    const item = await this.getItem<TodoItem>(todoKey(id));
    return item ? this.strip<Todo>(item) : null;
  }

  async create(todo: Todo): Promise<Todo> {
    const stored = await this.putNew({ ...todo, SK: todoKey(todo.id) });
    if (!stored) throw new ConflictError("Todo already exists.");
    return todo;
  }

  async update(id: string, spec: UpdateSpec, options: { onlyWhenOpen?: boolean } = {}): Promise<Todo | null> {
    const item = await this.updateItem<TodoItem>(
      todoKey(id),
      spec,
      options.onlyWhenOpen
        ? {
            condition: "attribute_exists(SK) AND (attribute_not_exists(#done) OR #done = :open)",
            conditionNames: { "#done": "done" },
            conditionValues: { ":open": false },
          }
        : {},
    );
    return item ? this.strip<Todo>(item) : null;
  }

  async remove(id: string): Promise<boolean> {
    return this.deleteItem(todoKey(id));
  }
}
