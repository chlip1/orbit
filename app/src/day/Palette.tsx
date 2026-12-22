import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/design/Icon";
import { groupSummaries } from "@/groups";
import { gamesHref, hrefOf } from "@/routes";
import { seenGroups } from "@/seen";
import { useStore } from "@/store";
import { seenAt } from "@/trust";
import { useToast } from "@/ui";
import { useJournal } from "./data";
import { shortLabel, useToday } from "./lib/day";

type Item = { group: string; label: string; hint?: string; run: () => void };

/** ⌘K: skok do dowolnego miejsca (także do grupy ekipy), szukanie w zadaniach, kalendarzu i notatkach, szybkie dopisanie. */
export function Palette({ onClose, onGo }: { onClose: () => void; onGo: (hash: string, day?: string) => void }) {
  const { todos, notes, events, features, addTodo, addNote } = useJournal();
  const store = useStore();
  const toast = useToast();
  const today = useToday();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => input.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const places = useMemo(() => {
    const list: { label: string; hash: string }[] = [
      { label: "Dzień", hash: "#/dzien" },
      { label: "Kalendarz", hash: "#/dzien/plan" },
      { label: "Notatki", hash: "#/dzien/notatki" },
      { label: "Zadania", hash: "#/dzien/zadania" },
      { label: "Nawyki", hash: "#/dzien/nawyki" },
      { label: "Ekipa: grupy", hash: "#/ekipa" },
      { label: "Ty", hash: "#/ty" },
      { label: "Statystyki", hash: "#/ty/statystyki" },
    ];
    if (features.includes("workouts")) list.push({ label: "Treningi", hash: "#/ty/treningi" });
    if (store.admin) list.push({ label: "Panel admina", hash: "#/ty/admin" });
    if (store.status === "ready" && store.me)
      for (const group of groupSummaries(store.full, store.me.id, seenGroups(), seenAt)) {
        list.push({ label: `Grupa: ${group.name}`, hash: `#/g/${group.id}` });
        list.push({ label: `Gry: ${group.name}`, hash: gamesHref(group.id) });
      }
    return list;
  }, [features, store.admin, store.status, store.me, store.full]);

  const items = useMemo<Item[]>(() => {
    const needle = query.trim().toLowerCase();
    const out: Item[] = [];
    if (needle) {
      out.push({ group: "Dopisz", label: `Zadanie: „${query.trim()}”`, hint: "na dziś", run: () => void addTodo({ text: query.trim(), plannedFor: today }).then(created => created && toast("Dodane zadanie, na dziś")) });
      out.push({ group: "Dopisz", label: `Notatka: „${query.trim()}”`, hint: "dziś", run: () =>
          void addNote(query.trim(), today).then(
            () => toast("Dodana notatka"),
            () => toast("Notatka się nie zapisała. Sprawdź połączenie."),
          ) });
    }
    for (const place of places) if (!needle || place.label.toLowerCase().includes(needle)) out.push({ group: "Przejdź", label: place.label, run: () => onGo(place.hash) });
    if (needle) {
      for (const todo of todos.filter(item => item.text.toLowerCase().includes(needle)).slice(0, 5))
        out.push({ group: "Zadania", label: todo.text, ...(todo.done && { hint: "zrobione" }), run: () => onGo("#/dzien/zadania") });
      for (const event of events.filter(item => item.title.toLowerCase().includes(needle)).slice(0, 5))
        out.push({ group: "Kalendarz", label: event.title, hint: `${event.time} · ${shortLabel(event.date)}`, run: () => onGo("#/dzien/plan", event.date) });
      for (const note of notes.filter(item => item.text.toLowerCase().includes(needle)).slice(0, 5))
        out.push({ group: "Notatki", label: note.text.split("\n")[0]!.slice(0, 70), hint: shortLabel(note.day), run: () => onGo(hrefOf({ tab: "day", view: "note", note: note.id })) });
    }
    return out.slice(0, 18);
  }, [query, places, todos, notes, events, today, addTodo, addNote, onGo, toast]);

  useEffect(() => setActive(0), [query]);

  const choose = (item: Item) => {
    item.run();
    onClose();
  };

  let lastGroup = "";
  return (
    <div className="palette-layer" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Szukaj i skacz">
        <div className="palette-input">
          <Icon name="search" />
          <input
            ref={input}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive(current => Math.min(current + 1, items.length - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive(current => Math.max(current - 1, 0));
              } else if (event.key === "Enter") {
                const item = items[active];
                if (item) choose(item);
              }
            }}
            placeholder="Szukaj albo dopisz"
            aria-label="Szukaj, skacz albo dopisz"
          />
          <button type="button" className="link" onClick={onClose}>
            Zamknij
          </button>
        </div>
        <div className="palette-list">
          {items.length === 0 && <p className="list-empty center">Nic nie pasuje.</p>}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            return (
              <div key={`${item.group}-${item.label}-${index}`}>
                {header && <p className="palette-group">{header}</p>}
                <button type="button" className={`palette-row${index === active ? " on" : ""}`} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
                  <span>{item.label}</span>
                  {item.hint && <small>{item.hint}</small>}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
