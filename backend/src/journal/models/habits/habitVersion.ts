import { z } from "zod";
import { isoDateSchema, normalizeDays, weekdaysSchema } from "@/journal/common";
import { cadenceSchema, type Cadence } from "./cadence";

export const habitVersionSchema = z.object({
  from: isoDateSchema,
  cadence: cadenceSchema,
  days: weekdaysSchema.optional(),
});

export type HabitVersion = z.output<typeof habitVersionSchema>;

export function buildVersion(input: { from: string; cadence: Cadence; days?: readonly number[] }): HabitVersion {
  if (input.cadence !== "custom") return { from: input.from, cadence: input.cadence };
  return { from: input.from, cadence: "custom", days: normalizeDays(input.days ?? []) };
}

export function versionEffectiveAt(versions: readonly HabitVersion[], date: string): HabitVersion | undefined {
  let effective: HabitVersion | undefined;
  for (const version of versions) {
    if (version.from <= date) effective = version;
  }
  return effective;
}

export function upsertVersion(
  versions: readonly HabitVersion[],
  input: { from: string; cadence?: Cadence; days?: readonly number[] },
): HabitVersion[] {
  const sameDay = versions.find(version => version.from === input.from);
  const base = sameDay ?? versionEffectiveAt(versions, input.from) ?? versions[0];
  const cadence = input.cadence ?? base?.cadence ?? "daily";
  const days = input.days ?? base?.days;
  const next = buildVersion({ from: input.from, cadence, days });
  return [...versions.filter(version => version.from !== input.from), next].sort((left, right) =>
    left.from.localeCompare(right.from),
  );
}
