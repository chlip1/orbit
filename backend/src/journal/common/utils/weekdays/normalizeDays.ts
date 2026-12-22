export function normalizeDays(days: readonly number[]): number[] {
  return [...new Set(days)].sort((left, right) => left - right);
}
