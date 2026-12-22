import { z } from "zod";

export const DEFAULT_DURATION_MIN = 60;
export const MAX_DURATION_MIN = 1440;

export const timeSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "expected a time in HH:MM")
  .refine(value => {
    const [hours, minutes] = value.split(":").map(Number) as [number, number];
    return hours < 24 && minutes < 60;
  }, "expected a valid time in HH:MM");

export const durationSchema = z.number().int().min(1).max(MAX_DURATION_MIN);
