import { z } from "zod";
import { isoDateSchema, nonEmptyTextSchema, weekdaysSchema } from "@/journal/common";
import { cadenceSchema } from "@/journal/models";

export const patchHabitRequestBodySchema = z
  .object({
    name: nonEmptyTextSchema.optional(),
    cadence: cadenceSchema.optional(),
    days: weekdaysSchema.optional(),
    from: isoDateSchema.optional(),
    archivedFrom: isoDateSchema.nullish(),
    restore: z.boolean().optional(),
  })
  .refine(input => !(input.restore === true && typeof input.archivedFrom === "string"), {
    message: "restore and archivedFrom are mutually exclusive",
    path: ["restore"],
  });

export type PatchHabitRequestBody = z.output<typeof patchHabitRequestBodySchema>;
