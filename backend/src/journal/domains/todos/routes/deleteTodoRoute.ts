import { noContent, route } from "@/journal/common";
import { TodoService } from "../services";
import type { TodoIdPathParams } from "../types";

export const deleteTodoRoute = route("DELETE", "/todos/:id", async ({ userId, params }) => {
  const { id } = params as unknown as TodoIdPathParams;
  await new TodoService(userId).remove(id);
  return noContent();
});
