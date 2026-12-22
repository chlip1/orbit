import { created, parse, route } from "@/journal/common";
import { TodoService } from "../services";
import { createTodoRequestBodySchema } from "../types";

export const createTodoRoute = route("POST", "/todos", async ({ userId, body }) =>
  created(await new TodoService(userId).create(parse(createTodoRequestBodySchema, body))),
);
