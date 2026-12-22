import { ApiError } from "./apiError";

export class BadRequestError extends ApiError {
  constructor(message = "Invalid request.") {
    super(400, message);
  }
}
