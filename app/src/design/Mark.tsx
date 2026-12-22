import { useEffect, useRef } from "react";

const BACK = "M4 32A28 9 0 0 1 60 32";
const FRONT = "M60 32A28 9 0 0 1 4 32";
const MOON_PATH = "M18 39.8A28 9 0 0 1 46 24.2A28 9 0 0 1 18 39.8";

export type MarkVariant = "solid" | "empty" | "intro";

export function Mark({ variant = "solid", size, className = "", title }: { variant?: MarkVariant; size?: number; className?: string; title?: string }) {
  const motion = useRef<SVGAnimateMotionElement>(null);
  useEffect(() => {
    if (variant !== "intro") return;
    const timer = window.setTimeout(() => motion.current?.beginElement?.(), 260);
    return () => window.clearTimeout(timer);
  }, [variant]);
  return (
    <svg
      className={`mark mark-${variant} ${className}`.trim()}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <g transform="rotate(-18 32 32)">
        <path className="mark-ring mark-back" d={BACK} pathLength={100} />
      </g>
      <circle className="mark-planet" cx="32" cy="32" r="15" />
      <g transform="rotate(-18 32 32)">
        <path className="mark-cut" d={FRONT} />
        <path className="mark-ring mark-front" d={FRONT} pathLength={100} />
        {variant === "intro" ? (
          <circle className="mark-moon" cx="0" cy="0" r="4.2">
            <animateMotion
              ref={motion}
              dur="0.8s"
              begin="indefinite"
              fill="freeze"
              calcMode="spline"
              keyPoints="0.5;1"
              keyTimes="0;1"
              keySplines=".2 .8 .2 1"
              path={MOON_PATH}
            />
          </circle>
        ) : (
          <circle className="mark-moon" cx="18" cy="39.8" r="4.2" />
        )}
      </g>
    </svg>
  );
}
