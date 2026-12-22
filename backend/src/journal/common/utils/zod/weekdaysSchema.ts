import { z } from "zod";

export const weekdaysSchema = z.array(z.number().int().min(0).max(6));
