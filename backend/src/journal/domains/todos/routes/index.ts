import type { Route } from "@/journal/common";
import { createTodoRoute } from "./createTodoRoute";
import { deleteTodoRoute } from "./deleteTodoRoute";
import { getTodosRoute } from "./getTodosRoute";
import { patchTodoRoute } from "./patchTodoRoute";

export const todoRoutes: Route[] = [getTodosRoute, createTodoRoute, patchTodoRoute, deleteTodoRoute];
