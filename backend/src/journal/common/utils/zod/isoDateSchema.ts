import { z } from "zod";
import { isIsoDate } from "../dates";

export const isoDateSchema = z
  .string()
  .refine(value => isIsoDate(value), { message: "expected an ISO date (YYYY-MM-DD)" });
