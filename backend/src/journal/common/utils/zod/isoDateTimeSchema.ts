import { z } from "zod";

/** Jak `z.string().datetime()` z Zod 3: znacznik UTC z „Z”, sekundy i ułamki sekund są opcjonalne. */
export const isoDateTimeSchema = z.union([z.iso.datetime(), z.iso.datetime({ precision: -1 })]);
