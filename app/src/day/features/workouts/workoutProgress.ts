import type { WorkoutSession, WorkoutSet } from "@/day/data/types";
import { weekdayIndex } from "@/day/lib/day";
import { PLANS, TRAINING_DAYS, type Exercise } from "./workoutPlan";

export interface Performance {
  date: string;
  sets: WorkoutSet[];
}

export interface ProgressPoint {
  date: string;
  kg: number;
  reps: number;
}

const KG_FORMAT = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 2 });

export const formatKg = (kg: number) => KG_FORMAT.format(kg);

export const isTrainingDay = (date: string) => TRAINING_DAYS.includes(weekdayIndex(date));

export function suggestedPlan(sessions: readonly WorkoutSession[], date: string): string {
  const own = sessions.find(session => session.date === date);
  if (own) return own.plan;
  const previous = sessions.filter(session => session.date < date).at(-1);
  if (!previous) return PLANS[0]!.id;
  const index = PLANS.findIndex(plan => plan.id === previous.plan);
  return PLANS[(index + 1) % PLANS.length]!.id;
}

export function lastPerformance(
  sessions: readonly WorkoutSession[],
  exerciseId: string,
  date: string
): Performance | null {
  for (let index = sessions.length - 1; index >= 0; index -= 1) {
    const session = sessions[index]!;
    if (session.date >= date) continue;
    const log = session.exercises.find(exercise => exercise.exerciseId === exerciseId);
    if (log && log.sets.length > 0) return { date: session.date, sets: log.sets };
  }
  return null;
}

const topKg = (sets: readonly WorkoutSet[]) => Math.max(...sets.map(set => set.kg));

export function nextTarget(exercise: Exercise, last: Performance | null): { kg: number; increase: boolean } | null {
  if (!last) return null;
  const top = topKg(last.sets);
  const working = last.sets.filter(set => set.kg === top);
  const earned = working.length >= exercise.sets && working.every(set => set.reps >= exercise.repsMax);
  return earned ? { kg: top + exercise.stepKg, increase: true } : { kg: top, increase: false };
}

export function progressSeries(sessions: readonly WorkoutSession[], exerciseId: string): ProgressPoint[] {
  const points: ProgressPoint[] = [];
  for (const session of sessions) {
    const log = session.exercises.find(exercise => exercise.exerciseId === exerciseId);
    if (!log || log.sets.length === 0) continue;
    const kg = topKg(log.sets);
    const reps = Math.max(...log.sets.filter(set => set.kg === kg).map(set => set.reps));
    points.push({ date: session.date, kg, reps });
  }
  return points;
}

export function sessionSummary(session: WorkoutSession): { sets: number; volume: number } {
  let sets = 0;
  let volume = 0;
  for (const exercise of session.exercises) {
    for (const set of exercise.sets) {
      sets += 1;
      volume += set.kg * set.reps;
    }
  }
  return { sets, volume: Math.round(volume) };
}

export function parseKg(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 && value <= 1000 ? value : null;
}

export function parseReps(text: string): number | null {
  const normalized = text.trim();
  if (!/^\d{1,3}$/.test(normalized)) return null;
  return Number(normalized);
}
