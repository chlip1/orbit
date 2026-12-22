import { z } from "zod";
import { isoDateSchema } from "@/journal/common";

export const listNotesQueryParamsSchema = z.object({
  q: z.string().optional(),
  day: isoDateSchema.optional(),
});

export type ListNotesQueryParams = z.output<typeof listNotesQueryParamsSchema>;
