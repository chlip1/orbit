import { useMemo, useState } from "react";
import { Icon } from "@/design/Icon";
import { hrefOf } from "@/routes";
import { BackLink, SectionHead } from "@/ui";
import { useJournal, type NoteEntry } from "./data";
import { groupNotes, notePreview } from "./features/notes/noteText";
import { Nudge, RowsLoading } from "./Item";
import { addDays, dayLabel, localTime } from "./lib/day";

export const NOTE_HINT = "Myśl, lista, cokolwiek, co chcesz zapamiętać. Zapisuje się sama.";

const SEARCH_FROM = 4;

export function NoteRow({ note, stamp }: { note: NoteEntry; stamp: string }) {
  const { title, snippet } = notePreview(note.text);
  return (
    <li className="item">
      <a className="item-open note-open" href={hrefOf({ tab: "day", view: "note", note: note.id })} aria-label={`Otwórz notatkę: ${title}`}>
        <span className="item-text">
          <span className="item-title">{title}</span>
          <small className="item-meta note-meta">
            <span className="num">{stamp}</span>
            {snippet && <span>{snippet}</span>}
          </small>
        </span>
        <Icon name="right" />
      </a>
    </li>
  );
}

export function NotesScreen({ today, onAdd }: { today: string; onAdd: () => void }) {
  const { notes, loading } = useJournal();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => groupNotes(needle ? notes.filter(note => note.text.toLowerCase().includes(needle)) : notes, today), [notes, needle, today]);
  const memories = useMemo(() => {
    const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
    return needle ? [] : notes.filter(note => note.day === addDays(today, -30) || note.day === yearAgo);
  }, [notes, needle, today]);
  const stampOf = (note: NoteEntry) => (note.day >= addDays(today, -1) && note.day <= today ? localTime(note.createdAt) : dayLabel(note.day));

  return (
    <div className="page day">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Notatki</h1>
      </header>

      {notes.length >= SEARCH_FROM && (
        <div className="search">
          <Icon name="search" />
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Szukaj w notatkach" aria-label="Szukaj w notatkach" />
        </div>
      )}

      {loading && (
        <section className="sec">
          <RowsLoading count={4} />
        </section>
      )}

      {!loading && notes.length === 0 && (
        <section className="sec">
          <Nudge icon="note" title="Pierwsza notatka czeka" action="Nowa notatka" onAction={onAdd}>
            {NOTE_HINT}
          </Nudge>
        </section>
      )}

      {needle && groups.length === 0 && <p className="calm">Nic nie pasuje do „{query.trim()}”.</p>}

      {memories.length > 0 && (
        <section className="sec" aria-labelledby="sec-memories">
          <SectionHead title="Tego dnia w przeszłości" id="sec-memories" />
          <ul className="list items">
            {memories.map(note => (
              <NoteRow key={note.id} note={note} stamp={dayLabel(note.day)} />
            ))}
          </ul>
        </section>
      )}

      {groups.map(group => (
        <section key={group.label} className="sec" aria-label={group.label}>
          <SectionHead title={group.label} />
          <ul className="list items">
            {group.notes.map(note => (
              <NoteRow key={note.id} note={note} stamp={stampOf(note)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
