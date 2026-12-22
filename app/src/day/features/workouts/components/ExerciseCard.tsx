import type { WorkoutSet } from "@/day/data";
import { dayLabel } from "@/day/lib/day";
import { Icon } from "@/design/Icon";
import type { Exercise } from "../workoutPlan";
import { formatKg, type Performance } from "../workoutProgress";

export interface SetDraft {
  kg: string;
  reps: string;
}

const restLabel = (exercise: Exercise, partner: string | undefined) => {
  if (exercise.restSec === 0) return `bez przerwy, od razu ${partner}`;
  const rest = exercise.restSec % 60 === 0 ? `${exercise.restSec / 60} min` : `${exercise.restSec} s`;
  return exercise.supersetWithPrevious ? `przerwa ${rest} po parze, potem znów ${partner}` : `przerwa ${rest}`;
};

const setsLabel = (sets: readonly WorkoutSet[]) => {
  const kg = new Set(sets.map(set => set.kg));
  if (kg.size === 1) return `${formatKg(sets[0]!.kg)} kg × ${sets.map(set => set.reps).join(" · ")}`;
  return sets.map(set => `${formatKg(set.kg)}×${set.reps}`).join(" · ");
};

export function ExerciseCard({
  exercise,
  number,
  partner,
  rows,
  last,
  target,
  onChange,
  onCommit,
}: {
  exercise: Exercise;
  number: string;
  partner?: string;
  rows: SetDraft[];
  last: Performance | null;
  target: { kg: number; increase: boolean } | null;
  onChange: (row: number, field: keyof SetDraft, value: string) => void;
  onCommit: (filledKgRow?: number) => void;
}) {
  const range = `${exercise.repsMin}–${exercise.repsMax}`;

  return (
    <div className="exrow">
      <div className="exhead">
        <span className="exnum num">{number}</span>
        <span className="exname">{exercise.name}</span>
        <a className="btn small" href={exercise.video} target="_blank" rel="noreferrer"
          aria-label={`Film: ${exercise.name}`} title="Film z techniką (YouTube)">
          <Icon name="right" />
          Film
        </a>
      </div>

      <p className="exmeta">
        {exercise.sets} × {range} · {restLabel(exercise, partner)}
      </p>
      <p className="excue">{exercise.cue}</p>

      <div className="exlast">
        {last ? (
          <span>
            ostatnio {dayLabel(last.date)}: <b>{setsLabel(last.sets)}</b>
          </span>
        ) : (
          <span>pierwszy raz — zacznij lekko i dopracuj technikę</span>
        )}
        {target && (
          <span className={`extarget${target.increase ? " up" : ""}`}>
            {target.increase ? `dołóż: ${formatKg(target.kg)} kg` : `zostań przy ${formatKg(target.kg)} kg`}
          </span>
        )}
      </div>

      <div className="exsets">
        <span className="exlabel">seria</span>
        <span className="exlabel">kg</span>
        <span className="exlabel">powt.</span>
        {rows.map((row, index) => (
          <div key={index} className="exset">
            <span className="num">{index + 1}</span>
            <input className="input" inputMode="decimal" enterKeyHint="next" autoComplete="off"
              aria-label={`${exercise.name}, seria ${index + 1}, kilogramy`}
              placeholder={target ? formatKg(target.kg) : "kg"} value={row.kg}
              onChange={event => onChange(index, "kg", event.target.value)} onBlur={() => onCommit(index)} />
            <input className="input" inputMode="numeric" enterKeyHint="next" autoComplete="off"
              aria-label={`${exercise.name}, seria ${index + 1}, powtórzenia`}
              placeholder={range} value={row.reps}
              onChange={event => onChange(index, "reps", event.target.value)} onBlur={() => onCommit()} />
          </div>
        ))}
      </div>
    </div>
  );
}
