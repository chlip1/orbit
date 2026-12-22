import { z } from "zod";

const name = z.string().min(1);

export const configSchema = z
  .object({
    region: name,
    profile: name,
    sources: z.object({
      ledger: z.object({ table: name, userPool: name, mediaBucket: name }),
      journal: z.object({ table: name, userPool: name }),
    }),
    target: z.object({ table: name, userPool: name, mediaBucket: name }),
  })
  .superRefine((config, context) => {
    const { ledger, journal } = config.sources;
    const target = config.target;
    if ([ledger.table, journal.table].includes(target.table))
      context.addIssue({ code: "custom", message: "the target table is also a source table" });
    if (ledger.table === journal.table)
      context.addIssue({ code: "custom", message: "the ledger and journal sources are the same table" });
    if (ledger.mediaBucket === target.mediaBucket)
      context.addIssue({ code: "custom", message: "the target bucket is also the source bucket" });
    if ([ledger.userPool, journal.userPool].includes(target.userPool))
      context.addIssue({ code: "custom", message: "the target user pool is also a source pool" });
  });

export type Config = z.infer<typeof configSchema>;

export const overridesSchema = z.object({
  ledger: z.record(z.string(), z.string().nullable()).default({}),
  journal: z.record(z.string(), z.string().nullable()).default({}),
});

export type Overrides = z.infer<typeof overridesSchema>;

export const noOverrides: Overrides = { ledger: {}, journal: {} };

export function readOnlyOf(config: Config): { tables: string[]; buckets: string[] } {
  return {
    tables: [config.sources.ledger.table, config.sources.journal.table],
    buckets: [config.sources.ledger.mediaBucket],
  };
}
