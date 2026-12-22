import { ApiError } from "./apiError";

export class NotFoundError extends ApiError {
  constructor(message = "Not found.") {
    super(404, message);
  }
}
