import { useLayoutEffect, useMemo, useRef } from "react";
import { Icon } from "@/design/Icon";
import { WEEKDAY_LETTERS } from "./features/habits/habitRhythm";
import { addDays, daysBetween, longDayLabel, weekStart } from "./lib/day";

const SPAN_WEEKS = 8;

function weeksAround(date: string, today: string): string[] {
  const near = Math.abs(daysBetween(today, date)) <= SPAN_WEEKS * 7;
  const middle = weekStart(near ? today : date);
  return Array.from({ length: SPAN_WEEKS * 2 + 3 }, (_, index) => addDays(middle, (index - SPAN_WEEKS - 1) * 7));
}

export function WeekStrip({ date, today, onDate, planned }: { date: string; today: string; onDate: (date: string) => void; planned: (date: string) => boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  const weeks = useMemo(() => weeksAround(date, today), [date, today]);
  const first = weeks[0]!;
  const index = weeks.indexOf(weekStart(date));
  const marked = useMemo(() => new Set(weeks.flatMap(week => WEEKDAY_LETTERS.map((_, day) => addDays(week, day))).filter(planned)), [weeks, planned]);

  useLayoutEffect(() => {
    const element = strip.current;
    if (!element) return;
    element.scrollTo({ left: index * element.clientWidth, behavior: placed.current ? "auto" : "instant" });
    placed.current = true;
  }, [index, first]);

  const turn = (direction: number) => {
    const element = strip.current;
    element?.scrollBy({ left: direction * element.clientWidth });
  };

  return (
    <nav className="strip" aria-label="Wybierz dzień">
      <button type="button" className="btn icon-only strip-step" aria-label="Poprzedni tydzień" onClick={() => turn(-1)}>
        <Icon name="left" />
      </button>
      <div className="strip-weeks" ref={strip}>
        {weeks.map(week => (
          <div key={week} className="strip-week">
            {WEEKDAY_LETTERS.map((letter, day) => {
              const cell = addDays(week, day);
              const has = marked.has(cell);
              return (
                <button
                  key={cell}
                  type="button"
                  className={`strip-day${cell === date ? " on" : ""}${cell === today ? " today" : ""}`}
                  aria-current={cell === date ? "date" : undefined}
                  aria-label={`${longDayLabel(cell)}${cell === today ? ", dziś" : ""}${has ? ", coś zaplanowane" : ""}`}
                  onClick={() => onDate(cell)}
                >
                  <small>{letter}</small>
                  <b className="num">{Number(cell.slice(8))}</b>
                  <i className={has ? "has" : ""} />
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <button type="button" className="btn icon-only strip-step" aria-label="Następny tydzień" onClick={() => turn(1)}>
        <Icon name="right" />
      </button>
    </nav>
  );
}
