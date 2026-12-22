import { useEffect, useState } from "react";
import { useJournal } from "@/day/data";
import { addDays, localTime, relativeDayLabel } from "@/day/lib/day";
import { Icon } from "@/design/Icon";
import { BackLink, Segment } from "@/ui";
import { PLANS, PLAN_RULES, planById } from "../workoutPlan";
import { isTrainingDay, suggestedPlan } from "../workoutProgress";
import { HistoryCard } from "./HistoryCard";
import { ProgressCard } from "./ProgressCard";
import { SessionLog } from "./SessionLog";

export function WorkoutsPage({ date, today, onDate }: { date: string; today: string; onDate: (date: string) => void }) {
  const { workouts, loading, putWorkout, removeWorkout } = useJournal();
  const session = workouts.find(entry => entry.date === date);
  const [planId, setPlanId] = useState(() => suggestedPlan(workouts, date));
  const [resets, setResets] = useState(0);

  useEffect(() => setPlanId(suggestedPlan(workouts, date)), [date, loading]);

  const plan = planById(planId) ?? PLANS[0]!;
  const locked = session !== undefined && session.exercises.length > 0;

  return (
    <div className="page">
      <BackLink href="#/ty" label="Ty" />
      <header className="page-head">
        <h1>Treningi</h1>
        <p className="lead">Plan A/B na górę ciała: serie, ciężary i postęp w czasie.</p>
      </header>

      <section className="sec">
        <div className="cal-nav">
          <button type="button" className="btn icon-only" aria-label="Poprzedni dzień" onClick={() => onDate(addDays(date, -1))}>
            <Icon name="left" />
          </button>
          <b className="cal-label">{relativeDayLabel(date, today)}</b>
          <button type="button" className="btn icon-only" aria-label="Następny dzień" onClick={() => onDate(addDays(date, 1))}>
            <Icon name="right" />
          </button>
          {date !== today && (
            <span className="cal-tools">
              <button type="button" className="btn small" onClick={() => onDate(today)}>
                Dziś
              </button>
            </span>
          )}
        </div>
        <Segment
          label="Plan treningu"
          value={plan.id}
          onChange={id => {
            if (!locked) setPlanId(id);
          }}
          options={PLANS.map(option => [option.id, option.name] as const)}
        />
        <p className="workout-meta">
          <b>{plan.focus}</b> · około 45 minut
        </p>
        <p className="hint">
          {locked
            ? `Zapisane ${localTime(session.updatedAt)}. Żeby zmienić plan tego dnia, usuń zapis w historii.`
            : isTrainingDay(date)
              ? "Dzień treningowy: pn, śr, pt na zmianę A i B."
              : "Dzień wolny w planie, ale trening możesz zapisać."}
        </p>
        <details className="rules">
          <summary>Zasady planu</summary>
          <ul>
            {PLAN_RULES.map(rule => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </details>
      </section>

      <section className="sec">
        {loading ? (
          <div className="list">
            <p className="list-empty">Wczytuję…</p>
          </div>
        ) : (
          <SessionLog
            key={`${date}:${plan.id}:${resets}`}
            plan={plan}
            date={date}
            session={session}
            sessions={workouts}
            onSave={exercises => putWorkout(date, { plan: plan.id, exercises })}
            onClear={() => removeWorkout(date)}
          />
        )}
      </section>

      <ProgressCard plan={plan} sessions={workouts} />
      <HistoryCard
        sessions={workouts}
        today={today}
        onOpen={onDate}
        onRemove={removed => {
          removeWorkout(removed);
          if (removed === date) setResets(count => count + 1);
        }}
      />
    </div>
  );
}
