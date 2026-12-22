import { ok, parse, route } from "@/journal/common";
import { TodoService } from "../services";
import { patchTodoRequestBodySchema, type TodoIdPathParams } from "../types";

export const patchTodoRoute = route("PATCH", "/todos/:id", async ({ userId, params, body }) => {
  const { id } = params as unknown as TodoIdPathParams;
  return ok(await new TodoService(userId).patch(id, parse(patchTodoRequestBodySchema, body)));
});
