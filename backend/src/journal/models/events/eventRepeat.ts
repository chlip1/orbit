import { z } from "zod";

export const eventRepeatSchema = z.enum(["daily", "weekly", "monthly"]);

export type EventRepeat = z.output<typeof eventRepeatSchema>;
