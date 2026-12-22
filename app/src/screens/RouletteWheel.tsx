import { useMemo } from "react";

/** Kolejność pól na kole europejskim, zgodnie z ruchem wskazówek zegara od góry. */
export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const SEGMENT = 360 / ORDER.length;
export const SPIN_MS = 6200;
export const colorOf = (n: number) => (n === 0 ? "zero" : RED.has(n) ? "red" : "black");

/** Obrót koła, przy którym pole z liczbą stoi na górze. */
export function restingRotation(number: number): number {
  return -(ORDER.indexOf(number) * SEGMENT + SEGMENT / 2);
}

function ring(index: number, outer: number, inner: number) {
  const start = ((index * SEGMENT - 90) * Math.PI) / 180;
  const end = (((index + 1) * SEGMENT - 90) * Math.PI) / 180;
  return [
    `M${(Math.cos(start) * outer).toFixed(3)} ${(Math.sin(start) * outer).toFixed(3)}`,
    `A${outer} ${outer} 0 0 1 ${(Math.cos(end) * outer).toFixed(3)} ${(Math.sin(end) * outer).toFixed(3)}`,
    `L${(Math.cos(end) * inner).toFixed(3)} ${(Math.sin(end) * inner).toFixed(3)}`,
    `A${inner} ${inner} 0 0 0 ${(Math.cos(start) * inner).toFixed(3)} ${(Math.sin(start) * inner).toFixed(3)}`,
    "Z",
  ].join(" ");
}

/**
 * Koło jak w kasynie: drewniana obręcz, metalowy tor kulki, pierścień z numerami, złote przegródki,
 * stożek i chromowany krzyż. Kulka toczy się w przeciwną stronę i na końcu wpada do pola na górze.
 */
export function RouletteWheel({
  rotation,
  spinning,
  spinKey,
  result,
}: {
  rotation: number;
  spinning: boolean;
  spinKey: string | null;
  result: number | null;
}) {
  const pockets = useMemo(
    () =>
      ORDER.map((n, index) => {
        const mid = (((index + 0.5) * SEGMENT - 90) * Math.PI) / 180;
        return {
          n,
          band: ring(index, 86, 73),
          pocket: ring(index, 73, 60),
          x: Math.cos(mid) * 79.5,
          y: Math.sin(mid) * 79.5,
          angle: (index + 0.5) * SEGMENT,
          fret: (index * SEGMENT * Math.PI) / 180,
        };
      }),
    [],
  );

  return (
    <div className="wheel">
      <svg viewBox="-112 -112 224 224" aria-hidden="true">
        <defs>
          <radialGradient id="wood" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#8a4b22" />
            <stop offset="70%" stopColor="#5a2c10" />
            <stop offset="100%" stopColor="#2a1206" />
          </radialGradient>
          <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff1b8" />
            <stop offset="45%" stopColor="#d9a93e" />
            <stop offset="100%" stopColor="#7a5414" />
          </linearGradient>
          <radialGradient id="track" cx="50%" cy="50%" r="50%">
            <stop offset="76%" stopColor="#1b1b1d" />
            <stop offset="84%" stopColor="#6d6f75" />
            <stop offset="90%" stopColor="#c9ccd3" />
            <stop offset="96%" stopColor="#5a5c61" />
            <stop offset="100%" stopColor="#202124" />
          </radialGradient>
          <radialGradient id="cone" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#f3d27a" />
            <stop offset="35%" stopColor="#9b6a1e" />
            <stop offset="100%" stopColor="#3b220b" />
          </radialGradient>
          <radialGradient id="chrome" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#c9ccd3" />
            <stop offset="100%" stopColor="#4b4e55" />
          </radialGradient>
          <radialGradient id="ballGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#e7e7e7" />
            <stop offset="100%" stopColor="#8f8f8f" />
          </radialGradient>
          <radialGradient id="shine" cx="35%" cy="20%" r="65%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.35)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>

        <circle r="111" fill="url(#wood)" />
        <circle r="104" fill="none" stroke="url(#gold)" strokeWidth="2.4" />
        <circle r="101" fill="url(#track)" />
        {Array.from({ length: 8 }, (_, index) => (
          <path key={index} d="M0 -97 l3 6 h-6 z" fill="url(#gold)" transform={`rotate(${index * 45 + 22.5})`} />
        ))}

        <g className="wheel-rotor" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? `transform ${SPIN_MS}ms cubic-bezier(0.1, 0.55, 0.12, 1)` : "none" }}>
          <circle r="87" fill="url(#gold)" />
          {pockets.map(item => (
            <g key={item.n}>
              <path d={item.band} className={`band band-${colorOf(item.n)}`} />
              <path d={item.pocket} className={`pocket pocket-${colorOf(item.n)}`} />
              <text x={item.x} y={item.y} transform={`rotate(${item.angle} ${item.x} ${item.y})`} className="band-label">
                {item.n}
              </text>
              <line
                x1={Math.sin(item.fret) * 60}
                y1={-Math.cos(item.fret) * 60}
                x2={Math.sin(item.fret) * 86}
                y2={-Math.cos(item.fret) * 86}
                stroke="url(#gold)"
                strokeWidth="1.1"
              />
            </g>
          ))}
          <circle r="73" fill="none" stroke="url(#gold)" strokeWidth="1.4" />
          <circle r="60" fill="url(#cone)" stroke="url(#gold)" strokeWidth="1.6" />
          {Array.from({ length: 8 }, (_, index) => (
            <line key={index} x1="0" y1="-24" x2="0" y2="-58" stroke="rgba(255,230,160,0.35)" strokeWidth="1" transform={`rotate(${index * 45})`} />
          ))}
          <g className="turret">
            {[0, 90].map(angle => (
              <g key={angle} transform={`rotate(${angle})`}>
                <rect x="-2.6" y="-40" width="5.2" height="80" rx="2.6" fill="url(#chrome)" />
                <circle cy="-40" r="4.6" fill="url(#chrome)" />
                <circle cy="40" r="4.6" fill="url(#chrome)" />
              </g>
            ))}
            <circle r="13" fill="url(#chrome)" stroke="#3a3c41" strokeWidth="1" />
            <circle r="5" fill="url(#gold)" />
          </g>
        </g>

        {result !== null || spinning ? (
          <g key={spinKey ?? "rest"} className={spinning ? "ball-orbit ball-orbit-spin" : "ball-orbit"}>
            <g className={spinning ? "ball-radius ball-radius-spin" : "ball-radius"}>
              <circle r="4.8" fill="url(#ballGrad)" />
            </g>
          </g>
        ) : null}

        <circle r="111" fill="url(#shine)" pointerEvents="none" />
      </svg>
      {result !== null && !spinning && <span className={`wheel-result wheel-result-${colorOf(result)}`}>{result}</span>}
    </div>
  );
}
