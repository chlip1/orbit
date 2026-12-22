import { useMemo, useState } from "react";
import type { WorkoutSession } from "@/day/data";
import { dayLabel, shortLabel } from "@/day/lib/day";
import type { Exercise, WorkoutPlan } from "../workoutPlan";
import { formatKg, progressSeries, type ProgressPoint } from "../workoutProgress";
import { ProgressChart } from "./ProgressChart";
import { SectionHead } from "@/ui";

function ProgressRow({ exercise, points }: { exercise: Exercise; points: ProgressPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  const first = points[0];
  const latest = points.at(-1);
  const shown = active === null ? latest : points[active];

  const caption = () => {
    if (active !== null && shown) return dayLabel(shown.date);
    if (points.length === 1) return "pierwszy zapis";
    const delta = latest!.kg - first!.kg;
    return `${delta > 0 ? "+" : ""}${formatKg(delta)} kg od ${shortLabel(first!.date)}`;
  };

  return (
    <div className="progrow">
      <div className="progname">{exercise.name}</div>
      {shown ? (
        <>
          <ProgressChart points={points} label={exercise.name} active={active} onActive={setActive} />
          <div className="progval">
            <b className="num">
              {formatKg(shown.kg)} kg × {shown.reps}
            </b>
            <span>{caption()}</span>
          </div>
        </>
      ) : (
        <div className="progempty">jeszcze bez zapisów</div>
      )}
    </div>
  );
}

export function ProgressCard({ plan, sessions }: { plan: WorkoutPlan; sessions: readonly WorkoutSession[] }) {
  const series = useMemo(
    () => plan.exercises.map(exercise => ({ exercise, points: progressSeries(sessions, exercise.id) })),
    [plan, sessions]
  );

  return (
    <section className="sec">
      <SectionHead title={`Postęp · ${plan.name}`} />
      <p className="sec-lede">Najcięższa seria z każdego treningu. Przesuń palcem po wykresie, żeby zobaczyć konkretny dzień.</p>
      <div className="list">
        {series.map(({ exercise, points }) => (
          <ProgressRow key={exercise.id} exercise={exercise} points={points} />
        ))}
      </div>
    </section>
  );
}
