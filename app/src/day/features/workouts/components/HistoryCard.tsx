import { useState } from "react";
import type { WorkoutSession } from "@/day/data";
import { dayLabel, relativeDayLabel } from "@/day/lib/day";
import { Icon } from "@/design/Icon";
import { ConfirmSheet } from "@/day/Confirm";
import { SectionHead } from "@/ui";
import { planById } from "../workoutPlan";
import { formatKg, sessionSummary } from "../workoutProgress";

const PAGE = 8;

export function HistoryCard({
  sessions,
  today,
  onOpen,
  onRemove,
}: {
  sessions: readonly WorkoutSession[];
  today: string;
  onOpen: (date: string) => void;
  onRemove: (date: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE);
  const [pending, setPending] = useState<string | null>(null);
  const newest = [...sessions].reverse();
  const rest = newest.length - limit;

  return (
    <section className="sec">
      <SectionHead title={`Historia · ${sessions.length}`} />
      <ul className="list">
      {newest.length === 0 && <li className="list-empty">Jeszcze bez treningów.</li>}
      {newest.slice(0, limit).map(session => {
        const { sets, volume } = sessionSummary(session);
        return (
          <li key={session.date} className="list-row">
            <button type="button" className="row-main history-open" onClick={() => onOpen(session.date)}>
              <b>{relativeDayLabel(session.date, today)}</b>
              <span>
                {planById(session.plan)?.name ?? session.plan} · {sets} serii · {formatKg(volume)} kg
              </span>
            </button>
            <button type="button" className="btn icon-only" aria-label="Usuń trening" onClick={() => setPending(session.date)}>
              <Icon name="trash" />
            </button>
          </li>
        );
      })}
      {newest.length > PAGE && (
        <li className="list-row list-more">
          <button type="button" className="link" onClick={() => setLimit(current => (rest > 0 ? current + PAGE : PAGE))}>
            {rest > 0 ? `Pokaż więcej (${rest})` : "Pokaż mniej"}
          </button>
        </li>
      )}
      </ul>
      {pending && (
        <ConfirmSheet title="Usunąć trening?"
          message={`Zapis z ${dayLabel(pending)} zniknie razem ze wszystkimi seriami i nie da się go przywrócić.`}
          confirmLabel="Usuń" onCancel={() => setPending(null)}
          onConfirm={() => {
            onRemove(pending);
            setPending(null);
          }} />
      )}
    </section>
  );
}
