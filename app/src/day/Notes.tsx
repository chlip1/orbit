import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/design/Icon";
import { BackLink, SectionHead } from "@/ui";
import { useJournal, type NoteEntry } from "./data";
import { addDays, dayLabel, localTime } from "./lib/day";
import { renderMarkdown } from "./markdown";

const groupLabel = (day: string, today: string) => {
  if (day === today) return "Dziś";
  if (day === addDays(today, -1)) return "Wczoraj";
  return dayLabel(day);
};

function Entry({ note, onPatch, onRemove }: { note: NoteEntry; onPatch: (text: string) => void; onRemove: () => void }) {
  const [editing, setEditing] = useState(false);
  const [tools, setTools] = useState(false);
  const [draft, setDraft] = useState(note.text);
  useEffect(() => setDraft(note.text), [note.text]);

  if (editing)
    return (
      <li className="note">
        <textarea autoFocus className="input" value={draft} onChange={event => setDraft(event.target.value)} rows={Math.max(3, draft.split("\n").length + 1)} aria-label="Treść wpisu" />
        <div className="actions">
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setDraft(note.text);
              setEditing(false);
            }}
          >
            Anuluj
          </button>
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              const value = draft.trim();
              setEditing(false);
              if (value && value !== note.text) onPatch(value);
              else setDraft(note.text);
            }}
          >
            Zapisz
          </button>
        </div>
      </li>
    );

  return (
    <li className="note">
      <div className="note-head">
        <span className="num">
          {localTime(note.createdAt)}
          {note.updatedAt ? " · edytowane" : ""}
        </span>
        <button type="button" className="btn icon-only" aria-label="Opcje wpisu" aria-expanded={tools} onClick={() => setTools(current => !current)}>
          <Icon name="dots" />
        </button>
      </div>
      <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(note.text) }} />
      {tools && (
        <div className="todo-tools tools-flush">
          <button
            type="button"
            className="chip"
            onClick={() => {
              setTools(false);
              setEditing(true);
            }}
          >
            <Icon name="edit" /> Edytuj
          </button>
          <button type="button" className="chip chip-danger" onClick={onRemove}>
            <Icon name="trash" /> Usuń wpis
          </button>
        </div>
      )}
    </li>
  );
}

export function NotesScreen({ date, today }: { date: string; today: string }) {
  const { notes, loading, patchNote, removeNote } = useJournal();
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? notes.filter(note => note.text.toLowerCase().includes(needle)) : notes;
  }, [notes, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, NoteEntry[]>();
    for (const note of visible) map.set(note.day, [...(map.get(note.day) ?? []), note]);
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [visible]);

  const flashback = useMemo(() => {
    const monthAgo = addDays(date, -30);
    const yearAgo = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
    return notes.filter(note => note.day === monthAgo || note.day === yearAgo);
  }, [notes, date]);

  return (
    <div className="page day notes-page">
      <BackLink href="#/dzien" label="Dzień" />
      <header className="page-head">
        <h1>Notatki</h1>
        <p className="lead">{loading ? "Wczytuję…" : notes.length === 0 ? null : `${notes.length} ${notes.length === 1 ? "wpis" : notes.length % 10 >= 2 && notes.length % 10 <= 4 && (notes.length % 100 < 12 || notes.length % 100 > 14) ? "wpisy" : "wpisów"}, najnowsze na górze`}</p>
      </header>

      <section className="sec sec-tight">
        {writing ? (
          <div className="panel">
            <NoteForm date={date} today={today} autoFocus onDone={() => setWriting(false)} onCancel={() => setWriting(false)} />
          </div>
        ) : (
          <button type="button" className="note-start" onClick={() => setWriting(true)}>
            <Icon name="edit" />
            <span>{date === today ? "Napisz wpis z dziś" : `Napisz wpis · ${dayLabel(date)}`}</span>
          </button>
        )}
        {notes.length > 3 && (
          <div className="search">
            <Icon name="search" />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Szukaj w notatkach" aria-label="Szukaj w notatkach" />
          </div>
        )}
      </section>

      {flashback.length > 0 && !query && (
        <section className="sec">
          <SectionHead title="Tego dnia w przeszłości" />
          <ul className="list notes">
            {flashback.map(note => (
              <li key={note.id} className="note">
                <div className="note-head">
                  <span>{dayLabel(note.day)}</span>
                </div>
                <div className="md" dangerouslySetInnerHTML={{ __html: renderMarkdown(note.text) }} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {loading && (
        <section className="sec">
          <ul className="list notes">
            <li className="note">
              <i className="sk w30" />
              <i className="sk w80" />
              <i className="sk w60" />
            </li>
          </ul>
        </section>
      )}

      {!loading && visible.length === 0 && <p className="list-empty center">{query ? "Nic nie znalazłem." : "Jeszcze nie ma wpisów."}</p>}

      {grouped.map(([day, entries]) => (
        <section key={day} className="sec sec-tight">
          <SectionHead title={groupLabel(day, today)}>
            <span className="sec-meta num">{entries.length}</span>
          </SectionHead>
          <ul className="list notes">
            {entries.map(note => (
              <Entry key={note.id} note={note} onPatch={text => patchNote(note.id, text)} onRemove={() => removeNote(note.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function NoteForm({ date, today, autoFocus = false, onDone, onCancel }: { date: string; today: string; autoFocus?: boolean; onDone?: () => void; onCancel?: () => void }) {
  const { addNote } = useJournal();
  const [text, setText] = useState("");
  const submit = () => {
    const value = text.trim();
    if (!value) return;
    addNote(value, date);
    setText("");
    onDone?.();
  };
  return (
    <form
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        submit();
      }}
    >
      <label className="field">
        <span>
          {date === today ? "Notatka z dziś" : `Notatka · ${dayLabel(date)}`}
          <em className="field-aside">Markdown działa</em>
        </span>
        <textarea
          autoFocus={autoFocus}
          value={text}
          rows={6}
          onChange={event => setText(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) submit();
          }}
          placeholder="Nowy wpis"
        />
      </label>
      <div className="actions">
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Anuluj
          </button>
        )}
        <button type="submit" className="btn primary" disabled={!text.trim()}>
          Zapisz wpis
        </button>
      </div>
    </form>
  );
}
