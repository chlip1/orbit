import { useState } from "react";
import { Icon } from "@/design/Icon";
import { durationLabel, shortDuration, type EventDraft } from "./Calendar";
import { useJournal, type Todo } from "./data";
import { summarize } from "./features/calendar/eventOccurrences";
import { untilLabel, type DayAgenda, type HabitTile, type TimedItem, type UpNext } from "./features/day/dayAgenda";
import { eventsWord } from "./features/day/dayPlan";
import { Check } from "./Habits";
import { timeOfMinutes } from "./lib/day";
import { TaskRow } from "./Todos";

const draftOf = (item: TimedItem, date: string): EventDraft => ({ event: item.event, date: item.event.date, time: item.event.time, occurrence: date });

function EventRow({ item, now, onPick }: { item: TimedItem; now: number; onPick: () => void }) {
  const { event, moment } = item;
  const meta =
    moment === "now" ? `trwa, do ${timeOfMinutes(item.end)}` : moment === "next" ? untilLabel(item.start - now) : shortDuration(event.durationMin);
  return (
    <li className={`list-row ev ev-${moment}`}>
      <button type="button" className="ev-line" onClick={onPick} aria-label={`${event.time}, ${event.title}, ${moment === "past" ? "minęło" : meta}${event.repeat ? `, ${summarize(event)}` : ""}`}>
        <span className="ev-time num">{event.time}</span>
        <span className="ev-body">
          <b>{event.title}</b>
          <small>
            {moment === "next" || moment === "now" ? <em>{meta}</em> : durationLabel(event.durationMin)}
            {event.repeat && (
              <>
                {" · "}
                {summarize(event)}
              </>
            )}
          </small>
        </span>
      </button>
    </li>
  );
}

export function DayList({ agenda, date, today, now, loading, onPick }: { agenda: DayAgenda; date: string; today: string; now: number; loading: boolean; onPick: (draft: EventDraft) => void }) {
  const { patchTodo, removeTodo } = useJournal();
  const [showPast, setShowPast] = useState(false);
  const [showDone, setShowDone] = useState<boolean | null>(null);

  if (loading)
    return (
      <ul className="list day-list" aria-busy="true">
        {[1, 2, 3].map(key => (
          <li key={key} className="list-row">
            <i className="sk sk-dot" />
            <i className="sk w70" />
          </li>
        ))}
      </ul>
    );

  if (agenda.empty)
    return (
      <div className="list">
        <p className="list-empty">{date < today ? "Tego dnia nic nie było zaplanowane." : "Nic zaplanowanego."}</p>
      </div>
    );

  const isToday = date === today;
  const hidePast = isToday && !showPast && agenda.past > 1;
  const doneOpen = showDone ?? agenda.done.length <= 2;
  const row = (todo: Todo) => (
    <TaskRow key={todo.id} todo={todo} today={today} date={date} actions={todo.done ? undefined : ["tomorrow", "unplan"]} onPatch={changes => patchTodo(todo.id, changes)} onRemove={() => removeTodo(todo.id)} />
  );
  const nowLine = (
    <li key="now" className="now-line" aria-label={`Teraz, ${timeOfMinutes(now)}`}>
      <i />
      <span className="num">{timeOfMinutes(now)}</span>
    </li>
  );

  return (
    <ol className="list day-list">
      {hidePast && (
        <li>
          <button type="button" className="day-earlier" onClick={() => setShowPast(true)}>
            <Icon name="up" /> Wcześniej {eventsWord(agenda.past)}
          </button>
        </li>
      )}
      {agenda.timed.flatMap((item, index) => [
        ...(index === agenda.nowAt ? [nowLine] : []),
        ...(hidePast && item.moment === "past" ? [] : [<EventRow key={`${item.event.id}-${date}`} item={item} now={now} onPick={() => onPick(draftOf(item, date))} />]),
      ])}
      {isToday && agenda.timed.length > 0 && agenda.nowAt === agenda.timed.length && nowLine}
      {agenda.open.length > 0 && agenda.timed.length > 0 && <li className="list-label">Bez godziny</li>}
      {agenda.open.map(row)}
      {agenda.done.length > 0 && (
        <li className="list-label">
          <button type="button" className="label-toggle" aria-expanded={doneOpen} onClick={() => setShowDone(!doneOpen)}>
            Zrobione · <span className="num">{agenda.done.length}</span>
            <Icon name={doneOpen ? "up" : "down"} />
          </button>
        </li>
      )}
      {doneOpen && agenda.done.map(row)}
    </ol>
  );
}

export function UpNextCard({ upNext, date, onPick }: { upNext: UpNext; date: string; onPick: (draft: EventDraft) => void }) {
  const { patchTodo } = useJournal();
  if (upNext.kind === "task")
    return (
      <section className="next" aria-label="Na początek">
        <p className="next-k">Na początek</p>
        <div className="next-line">
          <Check done={upNext.todo.done} shape="square" label={`Odhacz: ${upNext.todo.text}`} onClick={() => patchTodo(upNext.todo.id, { done: true })} />
          <b>{upNext.todo.text}</b>
        </div>
      </section>
    );
  const { item, minutes } = upNext;
  const now = item.moment === "now";
  return (
    <section className={`next${now ? " next-now" : ""}`} aria-label={now ? "Teraz" : "Dalej"}>
      <button type="button" className="next-open" onClick={() => onPick(draftOf(item, date))}>
        <p className="next-k">{now ? `Teraz · do ${timeOfMinutes(item.end)}` : `Dalej · ${untilLabel(minutes)}`}</p>
        <span className="next-line">
          <span className="num next-time">{item.event.time}</span>
          <b>{item.event.title}</b>
          <Icon name="right" />
        </span>
      </button>
    </section>
  );
}

export function HabitTiles({ tiles, date, onToggle }: { tiles: HabitTile[]; date: string; onToggle: (habitId: string) => void }) {
  return (
    <ul className="habit-grid">
      {tiles.map(({ habit, done, streak, locked }) => (
        <li key={`${habit.id}-${date}`}>
          <button
            type="button"
            role="checkbox"
            aria-checked={done}
            aria-disabled={locked || undefined}
            className={`habit-tile${done ? " on" : ""}${locked ? " locked" : ""}`}
            onClick={() => !locked && onToggle(habit.id)}
            aria-label={`${habit.name}${streak > 1 ? `, ${streak} dni z rzędu` : ""}${locked ? ", odhaczysz tego dnia" : ""}`}
          >
            <span className="tile-check" aria-hidden="true">
              <Icon name="check" />
            </span>
            <span className="tile-text" aria-hidden="true">
              <span className="tile-name">{habit.name}</span>
              {streak > 1 && (
                <span className={`streak${streak >= 7 ? " hot" : ""}`}>
                  <Icon name="flame" />
                  <span className="num">{streak}</span>
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
