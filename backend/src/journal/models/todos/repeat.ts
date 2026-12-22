import { z } from "zod";

export const repeatSchema = z.enum(["daily", "weekly", "monthly"]);

export type Repeat = z.output<typeof repeatSchema>;
