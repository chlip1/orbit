import { useCallback, useEffect, useRef, useState } from "react";
import type { ExerciseLog, WorkoutSession } from "@/day/data";
import type { WorkoutPlan } from "../workoutPlan";
import { lastPerformance, nextTarget, parseKg, parseReps } from "../workoutProgress";
import { ExerciseCard, type SetDraft } from "./ExerciseCard";

type Draft = Record<string, SetDraft[]>;

function initialDraft(plan: WorkoutPlan, session: WorkoutSession | undefined): Draft {
  const draft: Draft = {};
  for (const exercise of plan.exercises) {
    const logged = session?.plan === plan.id ? session.exercises.find(log => log.exerciseId === exercise.id) : undefined;
    const count = Math.max(exercise.sets, logged?.sets.length ?? 0);
    draft[exercise.id] = Array.from({ length: count }, (_, index) => {
      const set = logged?.sets[index];
      return set ? { kg: String(set.kg).replace(".", ","), reps: String(set.reps) } : { kg: "", reps: "" };
    });
  }
  return draft;
}

function toLogs(plan: WorkoutPlan, draft: Draft): ExerciseLog[] {
  return plan.exercises
    .map(exercise => ({
      exerciseId: exercise.id,
      sets: (draft[exercise.id] ?? []).flatMap(row => {
        const kg = parseKg(row.kg);
        const reps = parseReps(row.reps);
        return kg !== null && reps !== null && reps > 0 ? [{ kg, reps }] : [];
      }),
    }))
    .filter(log => log.sets.length > 0);
}

const numbering = (plan: WorkoutPlan) => {
  let block = 0;
  let letter = 0;
  return plan.exercises.map((exercise, index) => {
    const pairedNext = plan.exercises[index + 1]?.supersetWithPrevious === true;
    if (exercise.supersetWithPrevious) return `${block}${String.fromCharCode(97 + ++letter)}`;
    block += 1;
    letter = 0;
    return pairedNext ? `${block}a` : String(block);
  });
};

export function SessionLog({
  plan,
  date,
  session,
  sessions,
  onSave,
  onClear,
}: {
  plan: WorkoutPlan;
  date: string;
  session: WorkoutSession | undefined;
  sessions: readonly WorkoutSession[];
  onSave: (exercises: ExerciseLog[]) => void;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState(() => initialDraft(plan, session));
  const saved = useRef(JSON.stringify(session?.plan === plan.id ? toLogs(plan, initialDraft(plan, session)) : []));
  const numbers = numbering(plan);

  const change = useCallback((exerciseId: string, row: number, field: keyof SetDraft, value: string) => {
    setDraft(current => ({
      ...current,
      [exerciseId]: (current[exerciseId] ?? []).map((set, index) => (index === row ? { ...set, [field]: value } : set)),
    }));
  }, []);

  const fillKgDown = (exerciseId: string, row: number) => {
    const rows = draft[exerciseId] ?? [];
    const kg = rows[row]?.kg.trim();
    if (!kg || parseKg(kg) === null) return draft;
    const next = { ...draft, [exerciseId]: rows.map((set, index) => (index > row && !set.kg.trim() ? { ...set, kg } : set)) };
    setDraft(next);
    return next;
  };

  const commit = (current: Draft = draft) => {
    const logs = toLogs(plan, current);
    const serialized = JSON.stringify(logs);
    if (serialized === saved.current) return;
    saved.current = serialized;
    if (logs.length === 0) onClear();
    else onSave(logs);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => commit(), 1500);
    return () => window.clearTimeout(timer);
  }, [draft]);

  return (
    <div className="exercises">
      {plan.exercises.map((exercise, index) => {
        const last = lastPerformance(sessions, exercise.id, date);
        const partner = exercise.supersetWithPrevious ? numbers[index - 1] : exercise.restSec === 0 ? numbers[index + 1] : undefined;
        return (
          <ExerciseCard key={exercise.id} exercise={exercise} number={numbers[index]!} partner={partner}
            rows={draft[exercise.id] ?? []} last={last} target={nextTarget(exercise, last)}
            onChange={(row, field, value) => change(exercise.id, row, field, value)}
            onCommit={row => commit(row === undefined ? draft : fillKgDown(exercise.id, row))} />
        );
      })}
    </div>
  );
}
