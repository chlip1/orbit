import { z } from "zod";

export const cadenceSchema = z.enum(["daily", "weekdays", "custom"]);

export type Cadence = z.output<typeof cadenceSchema>;
