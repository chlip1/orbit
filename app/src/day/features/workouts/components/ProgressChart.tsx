import type { PointerEvent } from "react";
import { formatKg, type ProgressPoint } from "../workoutProgress";

const HEIGHT = 56;
const PAD = 6;

export function ProgressChart({
  points,
  label,
  active,
  onActive,
}: {
  points: ProgressPoint[];
  label: string;
  active: number | null;
  onActive: (index: number | null) => void;
}) {
  const values = points.map(point => point.kg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const x = (index: number) => (points.length === 1 ? 50 : (index / (points.length - 1)) * 100);
  const y = (kg: number) => (span === 0 ? HEIGHT / 2 : PAD + (1 - (kg - min) / span) * (HEIGHT - PAD * 2));
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index)} ${y(point.kg)}`).join(" ");

  const track = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    onActive(points.length === 1 ? 0 : Math.round(share * (points.length - 1)));
  };

  return (
    <div className="spark" role="img" aria-label={`${label}: od ${formatKg(min)} do ${formatKg(max)} kg`}
      onPointerDown={track} onPointerMove={track} onPointerLeave={() => onActive(null)}>
      <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" x2="100" y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} className="spark-base" />
        {active !== null && <line x1={x(active)} x2={x(active)} y1="0" y2={HEIGHT} className="spark-cross" />}
        {points.length > 1 && <path d={path} className="spark-line" />}
      </svg>
      {points.map((point, index) => (
        <i key={point.date} className={`spark-dot${index === active ? " on" : ""}`}
          style={{ left: `${x(index)}%`, top: `${(y(point.kg) / HEIGHT) * 100}%` }} />
      ))}
    </div>
  );
}
