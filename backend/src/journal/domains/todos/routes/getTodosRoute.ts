import { ok, route } from "@/journal/common";
import { TodoService } from "../services";

export const getTodosRoute = route("GET", "/todos", async ({ userId }) => ok(await new TodoService(userId).list()));
