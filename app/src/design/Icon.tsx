import type { ReactNode } from "react";

const dot = (cx: number, cy: number, r = 1.1) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

const PATHS = {
  day: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  crew: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19c.6-3.1 2.8-5 5.5-5s4.9 1.9 5.5 5" />
      <path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.6 14.3c1.6.7 2.6 2.3 2.9 4.7" />
    </>
  ),
  games: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      {dot(8.5, 8.5)}
      {dot(15.5, 15.5)}
      {dot(12, 12)}
    </>
  ),
  you: (
    <>
      <circle cx="12" cy="8.2" r="3.7" />
      <path d="M4.8 20c.9-3.7 3.7-6 7.2-6s6.3 2.3 7.2 6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  right: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  left: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  down: <path d="M6 9.5l6 6 6-6" />,
  up: <path d="M6 14.5l6-6 6 6" />,
  x: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  flame: <path d="M12 21c-3.6 0-6-2.4-6-5.6 0-2.6 1.6-4.4 3-5.8.3 1.6 1 2.6 2 3.1-.3-3.4 1.3-6.4 4-8.2-.2 2.5.6 4.2 1.8 5.7 1.1 1.4 2.2 2.9 2.2 5.1C19 18.6 16 21 12 21z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  note: (
    <>
      <path d="M6 3.5h8.5L19 8v12.5H6z" />
      <path d="M14 3.5V8.5h5M9 13h7M9 16.5h5" />
    </>
  ),
  task: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M8.5 12.2l2.3 2.3 4.7-4.9" />
    </>
  ),
  habit: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.3l2.4 2.4 4.6-4.8" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      {dot(12, 12, 1.3)}
    </>
  ),
  moon: <path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1 1M17.4 17.4l1 1M5.6 18.4l1-1M17.4 6.6l1-1" />
    </>
  ),
  logout: <path d="M14 4.5H6.5v15H14M10.5 12H20M16.5 8.5L20 12l-3.5 3.5" />,
  receipt: (
    <>
      <path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z" />
      <path d="M9 8.5h6M9 12h6M9 15.5h3" />
    </>
  ),
  car: (
    <>
      <path d="M4 16.5v-4l2-5h12l2 5v4z" />
      <path d="M4 12.5h16" />
      <circle cx="7.5" cy="16.5" r="1.8" />
      <circle cx="16.5" cy="16.5" r="1.8" />
    </>
  ),
  bed: (
    <>
      <path d="M3 18.5V6M3 14h18v4.5M21 14v-2.5A3.5 3.5 0 0 0 17.5 8H11v6" />
      <circle cx="7" cy="10.5" r="1.8" />
    </>
  ),
  cart: (
    <>
      <path d="M3 4h2.5l2.2 11h10.8L20.5 8H7" />
      <circle cx="9" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </>
  ),
  food: <path d="M7 3v7.5a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21V3c-2 1-3 3.5-3 6.5V13h3" />,
  drink: <path d="M6 4h12l-1.5 7.5a4.6 4.6 0 0 1-9 0zM12 15.5V20M8.5 20.5h7M7 8h10" />,
  ticket: (
    <>
      <path d="M3.5 6.5h17V10a2 2 0 0 0 0 4v3.5h-17V14a2 2 0 0 0 0-4z" />
      <path d="M14.5 6.5v11" strokeDasharray="1.6 2.2" />
    </>
  ),
  mountain: (
    <>
      <path d="M2.5 19.5L9 8l4 6.5 2.5-3.5 6 8z" />
      <path d="M7.4 10.8l1.6 1 1.4-1" />
    </>
  ),
  arrow: <path d="M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
    </>
  ),
  offline: (
    <>
      <path d="M3 3l18 18M8.5 16a5 5 0 0 1 7 0M5 12.5a10 10 0 0 1 4.2-2.3M19 12.5a10 10 0 0 0-3.7-2.2M2 9a14.5 14.5 0 0 1 5.3-3M22 9a14.5 14.5 0 0 0-9-3.9" />
      {dot(12, 19.5, 0.9)}
    </>
  ),
  chart: <path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" />,
  dumbbell: <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />,
  spin: (
    <>
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4v4.5h-4.5" />
    </>
  ),
  dots: (
    <>
      {dot(6, 12, 1.3)}
      {dot(12, 12, 1.3)}
      {dot(18, 12, 1.3)}
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  trash: <path d="M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6" />,
  camera: (
    <>
      <path d="M3.5 8.5A2 2 0 0 1 5.5 6.5h2l1.5-2.5h6l1.5 2.5h2a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
      <circle cx="12" cy="13" r="3.6" />
    </>
  ),
  history: (
    <>
      <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5" />
      <path d="M4 4v4.5h4.5M12 8v4.2l2.8 1.8" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  comment: <path d="M4.5 5.5h15v10.5h-8l-4.5 3.5V16h-2.5z" />,
  alert: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4.5" />
      {dot(12, 17.2, 1)}
    </>
  ),
  undo: <path d="M9 7L4.5 11.5 9 16M5 11.5h9.5a5 5 0 0 1 0 10H12" />,
  hand: <path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v6M14 10.5V6.5a1.5 1.5 0 0 1 3 0V14c0 4-2.5 6.5-6 6.5-2.6 0-4.1-1.4-5.4-3.6L4.2 14.4a1.5 1.5 0 0 1 2.5-1.6L8 14.5" />,
  rocket: (
    <>
      <path d="M12 3c3 2 4.5 5.2 4.5 9l-2 4h-5l-2-4c0-3.8 1.5-7 4.5-9z" />
      <circle cx="12" cy="9.5" r="1.6" />
      <path d="M9.5 16l-2.5 2.5M14.5 16l2.5 2.5M12 17v4" />
    </>
  ),
  cards: (
    <>
      <rect x="7.5" y="4" width="11" height="15" rx="2" transform="rotate(10 13 11.5)" />
      <path d="M5.5 6.5l-1 .2 2.3 13.2 7-1.2" />
    </>
  ),
  roulette: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5V9M12 15v5.5M3.5 12H9M15 12h5.5" />
    </>
  ),
  flag: <path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11" />,
  wheel: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 12L12 3.5M12 12l7.4 4.3M12 12l-7.4 4.3" />
      {dot(12, 12, 1.6)}
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  users: (
    <>
      <circle cx="12" cy="9" r="3.2" />
      <path d="M6.5 19.5c.5-3 2.7-5 5.5-5s5 2 5.5 5" />
      <circle cx="5.5" cy="10.5" r="2.2" />
      <circle cx="18.5" cy="10.5" r="2.2" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8.5-8.5M16 7l2.5 2.5M14 9l2 2" />
    </>
  ),
  download: <path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M5 19.5h14" />,
  backspace: (
    <>
      <path d="M9 5.5h10.5v13H9L3.5 12z" />
      <path d="M12 9.5l5 5M17 9.5l-5 5" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size, className = "", label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg
      className={`ic ${className}`.trim()}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {PATHS[name]}
    </svg>
  );
}

export const ICON_NAMES = Object.keys(PATHS) as IconName[];
