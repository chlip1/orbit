import { useMemo, type CSSProperties } from "react";
import type { Member } from "../model";
import { Avatar } from "../ui";

/**
 * Stadion z góry: owalna bieżnia z torem dla każdego biegacza, linia start/meta na dolnej prostej,
 * trybuny z kibicami dookoła. Pozycja 0–200 to 2 okrążenia; tor wewnętrzny i zewnętrzny liczą się
 * proporcjonalnie, więc nikt nie ma przewagi.
 */

export const FINISH = 200;
const W = 360;
const H = 250;
const CX = W / 2;
const CY = H / 2;
const STRAIGHT = 150;

/** Promień toru: tor 0 to zewnętrzny. */
function laneRadius(lane: number, lanes: number) {
  const gap = Math.min(13, 64 / Math.max(lanes, 1));
  return 92 - gap * (lane + 0.5);
}

/** Punkt na owalu o promieniu r dla ułamka okrążenia 0–1, start na środku dolnej prostej, w prawo. */
export function pointAt(r: number, fraction: number) {
  const half = STRAIGHT / 2;
  const arc = Math.PI * r;
  const total = 2 * STRAIGHT + 2 * arc;
  let s = (((fraction % 1) + 1) % 1) * total;
  if (s < half) return { x: CX + s, y: CY + r, angle: 0 };
  s -= half;
  if (s < arc) {
    const t = s / r;
    return { x: CX + half + Math.sin(t) * r, y: CY + Math.cos(t) * r, angle: -(t * 180) / Math.PI };
  }
  s -= arc;
  if (s < STRAIGHT) return { x: CX + half - s, y: CY - r, angle: 180 };
  s -= STRAIGHT;
  if (s < arc) {
    const t = s / r;
    return { x: CX - half - Math.sin(t) * r, y: CY - Math.cos(t) * r, angle: 180 - (t * 180) / Math.PI };
  }
  s -= arc;
  return { x: CX - half + s, y: CY + r, angle: 0 };
}

function stadiumPath(r: number) {
  const half = STRAIGHT / 2;
  return `M${CX - half} ${CY + r} H${CX + half} A${r} ${r} 0 0 0 ${CX + half} ${CY - r} H${CX - half} A${r} ${r} 0 0 0 ${CX - half} ${CY + r} Z`;
}

export function RaceTrack({
  runners,
  positions,
  memberById,
  leader,
  winner,
  effects,
  meId,
  boosting = new Set(),
  items = [],
  zoom = false,
}: {
  runners: string[];
  positions: number[];
  memberById: Map<string, Member>;
  leader: string | null;
  winner: string | null;
  effects: Map<number, string>;
  meId: string | undefined;
  /** tory biegaczy, którzy właśnie mają turbo (ogień za nimi) */
  boosting?: Set<number>;
  /** rzeczy zostawione na torze: skórki od banana, puszki */
  items?: { key: string; lane: number; position: number; icon: string }[];
  /** kamera: przybliżenie na metę na ostatniej prostej */
  zoom?: boolean;
}) {
  const lanes = runners.length;
  const outer = laneRadius(-0.5, lanes);
  const inner = laneRadius(lanes - 0.5, lanes);
  const crowd = useMemo(() => {
    const dots: { x: number; y: number; c: string; d: number }[] = [];
    const colors = ["#ffb020", "#ff3b3b", "#ffffff", "#7aa2ff", "#35f29a", "#ff7ad9"];
    for (let ring = 0; ring < 3; ring++) {
      const r = 104 + ring * 6.5;
      for (let index = 0; index < 64; index++) {
        const point = pointAt(r, index / 64 + ring * 0.007);
        dots.push({ x: point.x, y: point.y, c: colors[(index * 7 + ring * 3) % colors.length]!, d: (index * 37 + ring * 11) % 9 });
      }
    }
    return dots;
  }, []);

  return (
    <div className="stadium">
      <div className={zoom ? "stadium-camera stadium-camera-zoom" : "stadium-camera"}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <defs>
          <linearGradient id="tartan" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c4532f" />
            <stop offset="1" stopColor="#8e2f17" />
          </linearGradient>
          <radialGradient id="infield" cx="50%" cy="50%" r="60%">
            <stop offset="0" stopColor="#1d2532" />
            <stop offset="1" stopColor="#0b0f16" />
          </radialGradient>
          <pattern id="checker" width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="4" fill="#fff" />
            <rect width="2" height="2" fill="#111" />
            <rect x="2" y="2" width="2" height="2" fill="#111" />
          </pattern>
        </defs>

        {/* trybuny i kibice */}
        <path d={stadiumPath(118)} fill="#151820" />
        <path d={stadiumPath(101)} fill="#0e1117" />
        {crowd.map((dot, index) => (
          <circle key={index} cx={dot.x} cy={dot.y} r="1.7" fill={dot.c} className={`fan fan-${dot.d}`} />
        ))}

        {/* bieżnia */}
        <path d={stadiumPath((outer + inner) / 2)} fill="none" stroke="url(#tartan)" strokeWidth={outer - inner} />
        {Array.from({ length: lanes + 1 }, (_, index) => (
          <path key={index} d={stadiumPath(laneRadius(index - 0.5, lanes))} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={index === 0 || index === lanes ? 1.2 : 0.6} />
        ))}
        <path d={stadiumPath(inner)} fill="url(#infield)" />
        <text x={CX} y={CY - 4} className="infield-logo">
          ORBIT
        </text>
        <text x={CX} y={CY + 14} className="infield-sub">
          WYŚCIG EKIPY
        </text>

        {/* linia start/meta */}
        <rect x={CX - 3} y={CY + inner} width="6" height={outer - inner} fill="url(#checker)" />
      </svg>

      {items.map(item => {
        const point = pointAt(laneRadius(item.lane, lanes), item.position / (FINISH / 2));
        return (
          <span key={item.key} className="track-item" style={{ left: `${(point.x / W) * 100}%`, top: `${(point.y / H) * 100}%` }}>
            {item.icon}
          </span>
        );
      })}

      {runners.map((id, lane) => {
        const position = positions[lane] ?? 0;
        const point = pointAt(laneRadius(lane, lanes), position / (FINISH / 2));
        const effect = effects.get(lane);
        return (
          <span
            key={id}
            className={`racer${leader === id ? " racer-leader" : ""}${winner === id ? " racer-winner" : ""}${id === meId ? " racer-me" : ""}${boosting.has(lane) ? " racer-boost" : ""}`}
            style={{ left: `${(point.x / W) * 100}%`, top: `${(point.y / H) * 100}%`, zIndex: Math.round(position) + 10 } as CSSProperties}
          >
            <Avatar member={memberById.get(id)} size={24} crown={winner === id} />
            {effect && <span className="racer-effect">{effect}</span>}
          </span>
        );
      })}
      </div>
    </div>
  );
}
