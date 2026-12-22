export const FEATURES = ["workouts"] as const;

export type Feature = (typeof FEATURES)[number];
