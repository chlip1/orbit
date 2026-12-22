import { useState } from "react";
import { Icon } from "@/design/Icon";
import { durationLabel, shortDuration, type EventDraft } from "./Calendar";
import { summarize } from "./features/calendar/eventOccurrences";
import { untilLabel, type DayAgenda, type TimedItem } from "./features/day/dayAgenda";
import { eventsWord } from "./features/day/dayPlan";
import { timeOfMinutes } from "./lib/day";

const draftOf = (item: TimedItem, date: string): EventDraft => ({ event: item.event, date: item.event.date, time: item.event.time, occurrence: date });

function EventRow({ item, now, onPick }: { item: TimedItem; now: number; onPick: () => void }) {
  const { event, moment } = item;
  const meta = moment === "now" ? `trwa, do ${timeOfMinutes(item.end)}` : moment === "next" ? untilLabel(item.start - now) : shortDuration(event.durationMin);
  return (
    <li className={`list-row ev ev-${moment}`}>
      <button type="button" className="ev-line" onClick={onPick} aria-label={`Edytuj wydarzenie: ${event.time}, ${event.title}, ${moment === "past" ? "minęło" : meta}${event.repeat ? `, ${summarize(event)}` : ""}`}>
        <span className="ev-time num">{event.time}</span>
        <span className="ev-body">
          <b>{event.title}</b>
          <small>
            {moment === "next" || moment === "now" ? <em>{meta}</em> : durationLabel(event.durationMin)}
            {event.repeat && ` · ${summarize(event)}`}
          </small>
        </span>
        <Icon name="right" />
      </button>
    </li>
  );
}

export function DayEvents({ agenda, date, today, now, onPick }: { agenda: DayAgenda; date: string; today: string; now: number; onPick: (draft: EventDraft) => void }) {
  const [showPast, setShowPast] = useState(false);
  const hidePast = date === today && !showPast && agenda.past > 0 && agenda.timed.length > 1;
  return (
    <ol className="list day-list">
      {hidePast && (
        <li>
          <button type="button" className="day-earlier" onClick={() => setShowPast(true)}>
            <Icon name="down" /> Wcześniej {eventsWord(agenda.past)}
          </button>
        </li>
      )}
      {agenda.timed.map(item => (hidePast && item.moment === "past" ? null : <EventRow key={`${item.event.id}-${date}`} item={item} now={now} onPick={() => onPick(draftOf(item, date))} />))}
    </ol>
  );
}
