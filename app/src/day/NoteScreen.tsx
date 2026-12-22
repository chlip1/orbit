import { useEffect, useRef, useState } from "react";
import { Icon } from "@/design/Icon";
import { hrefOf } from "@/routes";
import { go, goBack } from "@/shell/useRoute";
import { BackLink, Empty, useToast } from "@/ui";
import { useJournal, type NoteEntry } from "./data";
import { NoteSaver, type SaveStatus } from "./features/notes/noteSaver";
import { hasMarkdown } from "./features/notes/noteText";
import { localTime, longDayLabel } from "./lib/day";
import { renderMarkdown } from "./markdown";
import { useUndo } from "./useUndo";

const NOTES = hrefOf({ tab: "day", view: "notes" });

const unsaved = new Map<string, string>();

const STATUS: Record<SaveStatus, string> = { idle: "", saving: "Zapisuję…", saved: "Zapisane", failed: "Nie zapisane" };

export function NoteScreen({ id, day }: { id: string | null; day: string }) {
  const { notes, loading } = useJournal();
  const [opened] = useState(() => (id ? notes.find(note => note.id === id) : undefined));
  const note = opened ?? (id ? notes.find(item => item.id === id) : undefined);
  if (id && !note)
    return (
      <div className="page day">
        <BackLink href={NOTES} label="Notatki" />
        {loading ? (
          <div className="sk-lines note-loading" aria-busy="true">
            <i className="sk w80" />
            <i className="sk w60" />
          </div>
        ) : (
          <Empty title="Tej notatki już nie ma">Mogła zostać usunięta na innym urządzeniu.</Empty>
        )}
      </div>
    );
  return <NoteEditor key={id ?? `new-${day}`} note={note} day={note?.day ?? day} />;
}

function NoteEditor({ note: initial, day }: { note: NoteEntry | undefined; day: string }) {
  const [note] = useState(initial);
  const journal = useJournal();
  const toast = useToast();
  const undoable = useUndo();
  const key = note?.id ?? `new-${day}`;
  const [text, setText] = useState(() => unsaved.get(key) ?? note?.text ?? "");
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [formatted, setFormatted] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const removed = useRef(false);
  const latest = useRef({ journal, toast, undoable, text });
  latest.current = { journal, toast, undoable, text };

  const [saver] = useState(
    () =>
      new NoteSaver({
        id: note?.id ?? null,
        text: note?.text ?? "",
        create: async value => {
          const created = await latest.current.journal.addNote(value, day);
          if (field.current) window.history.replaceState(null, "", hrefOf({ tab: "day", view: "note", note: created.id }));
          return created.id;
        },
        update: (id, value) => latest.current.journal.saveNote(id, value),
        onStatus: setStatus,
      }),
  );

  useEffect(() => {
    if (unsaved.has(key)) saver.edit(latest.current.text);
    const settle = () => {
      if (document.hidden) void saver.flush();
    };
    const retry = () => void saver.flush();
    document.addEventListener("visibilitychange", settle);
    window.addEventListener("online", retry);
    return () => {
      document.removeEventListener("visibilitychange", settle);
      window.removeEventListener("online", retry);
      if (removed.current) return;
      void saver.flush().then(saved => {
        const { journal: now, toast: say, undoable: offer, text: written } = latest.current;
        if (!saved) {
          unsaved.set(key, written);
          say("Notatka się nie zapisała", { label: "Wróć", run: () => go(hrefOf(note ? { tab: "day", view: "note", note: note.id } : { tab: "day", view: "new-note", day })) });
          return;
        }
        unsaved.delete(key);
        if (saver.empty && saver.id && !removed.current) {
          removed.current = true;
          offer("Pusta notatka usunięta", now.removeNote(saver.id));
        }
      });
    };
  }, [saver, key, day, note]);

  const remove = () => {
    removed.current = true;
    unsaved.delete(key);
    void saver.flush().then(() => {
      if (saver.id) undoable("Notatka usunięta", journal.removeNote(saver.id));
    });
    goBack(NOTES);
  };

  return (
    <article className="page day note-full">
      <header className="note-bar">
        <BackLink label="Wróć" onClick={() => goBack(NOTES)} />
        <span className={`note-status${status === "failed" ? " failed" : ""}`} role="status">
          {STATUS[status]}
          {status === "failed" && (
            <button type="button" className="link" onClick={() => void saver.flush()}>
              Ponów
            </button>
          )}
        </span>
        {(note || text) && (
          <button type="button" className="link link-danger" onClick={remove}>
            <Icon name="trash" />
            Usuń
          </button>
        )}
      </header>

      <div className="note-date">
        <span>
          {longDayLabel(day)}
          {note && `, ${localTime(note.createdAt)}`}
        </span>
        {hasMarkdown(text) && (
          <button type="button" className="link" aria-pressed={formatted} onClick={() => setFormatted(!formatted)}>
            {formatted ? "Edytuj" : "Podgląd"}
          </button>
        )}
      </div>

      {formatted && hasMarkdown(text) ? (
        <div className="md note-view" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />
      ) : (
        <label className="grow note-grow" data-value={text}>
          <span className="visually-hidden">Treść notatki</span>
          <textarea
            ref={field}
            value={text}
            autoFocus={!note}
            autoCapitalize="sentences"
            placeholder="Zacznij pisać…"
            onChange={event => {
              setText(event.target.value);
              saver.edit(event.target.value);
            }}
          />
        </label>
      )}
    </article>
  );
}
