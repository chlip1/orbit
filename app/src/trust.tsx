import { useEffect, useRef, useState, type RefObject } from "react";
import { api, errorMessage, uploadPhoto } from "./api";
import type { LogEntry, Member } from "./model";
import { formatMoney } from "./money";
import { Avatar } from "./ui";
import { STORAGE } from "./brand";
import { Icon } from "./design/Icon";
import { useStore } from "./store";

/** Zdjęcie dowodu zmniejszone do 1600 px, żeby szybko szło przez komórkę. */
async function receiptJpeg(file: File, max = 1600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", 0.82));
}

export async function uploadReceipt(file: File): Promise<string> {
  const blob = await receiptJpeg(file);
  const { uploadUrl, receiptKey } = await api.receiptUpload();
  await uploadPhoto(uploadUrl, blob);
  return receiptKey;
}

export function ReceiptField({
  value,
  onChange,
  label,
  hint,
  disabled,
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setState("Wgrywam…");
    try {
      onChange(await uploadReceipt(file));
      setState(null);
    } catch (cause) {
      setState(errorMessage(cause));
    }
  }

  return (
    <div className="field">
      <span>{label}</span>
      <div className="receipt-field">
        {value ? (
          <a href={`/${value}`} target="_blank" rel="noreferrer" className="receipt-thumb">
            <img src={`/${value}`} alt="Dowód zakupu" />
          </a>
        ) : (
          <span className="receipt-empty" aria-hidden="true">
            <Icon name="receipt" />
          </span>
        )}
        <div className="receipt-actions">
          <button type="button" className="btn small" onClick={() => input.current?.click()} disabled={disabled}>
            {value ? "Zmień zdjęcie" : "Dodaj zdjęcie"}
          </button>
          <span className="hint" role="status">
            {state ?? hint}
          </span>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={event => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

export function ReceiptView({ receiptKey, label }: { receiptKey: string | null; label: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      {receiptKey ? (
        <a href={`/${receiptKey}`} target="_blank" rel="noreferrer" className="receipt-thumb receipt-thumb-big">
          <img src={`/${receiptKey}`} alt={label} />
        </a>
      ) : (
        <p className="hint">Brak dowodu (dodane przed wprowadzeniem dowodów).</p>
      )}
    </div>
  );
}

const time = (iso: string) =>
  new Date(iso).toLocaleString("pl-PL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function logText(entry: LogEntry, memberById: Map<string, Member>, meId: string | undefined): string {
  const who = (id?: string) => (id && id === meId ? "ty" : memberById.get(id ?? "")?.name ?? "ktoś");
  const actor = entry.actorId === meId ? "Ty" : who(entry.actorId);
  const amount = entry.amountCents !== undefined ? formatMoney(entry.amountCents) : "";
  const subject = entry.title ? `„${entry.title}”` : "";
  const pair = `${who(entry.fromId)} → ${who(entry.toId)}`;
  switch (entry.action) {
    case "expense.create":
      return `${actor}: nowy wydatek ${subject}, ${amount}`;
    case "expense.update":
      return entry.previousAmountCents !== undefined && entry.previousAmountCents !== entry.amountCents
        ? `${actor}: zmiana ${subject}, ${formatMoney(entry.previousAmountCents)} → ${amount}`
        : `${actor}: poprawka ${subject}, ${amount}`;
    case "expense.delete":
      return `${actor}: usunięty wydatek ${subject}, ${amount}`;
    case "expense.dispute":
      return `${actor}: kwestionuje ${subject}: ${entry.reason ?? ""}`;
    case "expense.undispute":
      return `${actor}: wycofuje sprzeciw do ${subject}`;
    case "payment.create":
      return `${actor}: wpisuje spłatę ${pair}, ${amount}`;
    case "payment.confirm":
      return `${actor}: potwierdza odbiór ${pair}, ${amount}`;
    case "payment.reject":
      return `${actor}: odrzuca spłatę ${pair}, ${amount}: nie dotarło`;
    case "payment.cancel":
      return `${actor}: wycofuje niepotwierdzoną spłatę ${pair}, ${amount}`;
    case "payment.withdraw":
      return `${actor}: cofa potwierdzoną spłatę ${pair}, ${amount}`;
    case "payment.resubmit":
      return `${actor}: wysyła spłatę ponownie ${pair}, ${amount}`;
    case "expense.restore-request":
      return `${actor}: prosi o przywrócenie ${subject}`;
    case "wheel.spin":
      return `${actor}: losowanie „${entry.title ?? ""}”, wypadło na: ${who(entry.toId)}${entry.amountCents ? `, rachunek ${amount}` : ""}`;
    case "chips.grant":
      return `${actor}: ${(entry.amountCents ?? 0) > 0 ? "przydziela" : "odejmuje"} ${who(entry.toId)} ${Math.abs(entry.amountCents ?? 0)} żetonów`;
    case "basket.create":
      return `${actor}: nowy koszyk ${subject}`;
    case "basket.update":
      return `${actor}: zmiana koszyka ${subject}`;
    case "basket.delete":
      return `${actor}: usunięty koszyk ${subject}`;
    case "member.password-reset":
      return entry.subjectId === meId
        ? `${actor}: reset hasła Twojego konta`
        : `${actor}: reset hasła konta ${memberById.get(entry.subjectId)?.name ?? entry.title ?? "ktoś"}`;
  }
}

export function LogList({ subjectId, limit }: { subjectId?: string; limit?: number }) {
  const { snapshot, memberById, me } = useStore();
  const entries = snapshot.log.filter(entry => !subjectId || entry.subjectId === subjectId).slice(0, limit);
  if (entries.length === 0) return <div className="list"><p className="list-empty">Brak wpisów.</p></div>;
  return (
    <ol className="log">
      {entries.map(entry => (
        <li key={entry.id} className={`log-entry log-${entry.action.split(".")[1]}`}>
          <span className="log-text">{logText(entry, memberById, me?.id)}</span>
          <time className="log-time" dateTime={entry.at}>
            {time(entry.at)}
          </time>
        </li>
      ))}
    </ol>
  );
}

/** Mały przycisk paragonu do jednego rzędu z datą: miniatura, gdy jest, aparat, gdy go brak. */
export function CompactReceipt({
  value,
  onChange,
  required,
  inputRef,
  onBusy,
  label = "paragon",
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  required: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  onBusy?: (busy: boolean) => void;
  label?: string;
}) {
  const own = useRef<HTMLInputElement>(null);
  const input = inputRef ?? own;
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  async function pick(file: File | undefined) {
    if (!file) return;
    setState("busy");
    onBusy?.(true);
    try {
      onChange(await uploadReceipt(file));
      setState("idle");
    } catch {
      setState("error");
    }
    onBusy?.(false);
  }
  return (
    <>
      <button
        type="button"
        className={value ? "receipt-compact receipt-compact-on" : required ? "receipt-compact receipt-compact-missing" : "receipt-compact"}
        onClick={() => input.current?.click()}
      >
        {value ? <img src={`/${value}`} alt="" /> : <Icon name="camera" />}
        <span className="receipt-compact-text">
          <strong>{state === "busy" ? "Wgrywam…" : value ? "Zdjęcie dodane" : `Dodaj ${label}`}</strong>
          <small>{state === "error" ? "Nie udało się, spróbuj innego" : value ? "stuknij, żeby zmienić" : required ? "wymagany" : "opcjonalnie"}</small>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={event => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </>
  );
}

/* ───────── dyskusja pod wydatkiem albo spłatą ───────── */

const SEEN_KEY = STORAGE.seenComments;

/** Kiedy ostatnio oglądałem dyskusję danej rzeczy (do licznika nowych komentarzy). */
export function seenAt(subjectId: string): string {
  try {
    return (JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string>)[subjectId] ?? "";
  } catch {
    return "";
  }
}

function markSeen(subjectId: string) {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string>;
    all[subjectId] = new Date().toISOString();
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // brak miejsca w pamięci przeglądarki: licznik nowych po prostu się nie wyzeruje
  }
}

export function CommentThread({ subjectKind, subjectId }: { subjectKind: "expense" | "payment"; subjectId: string }) {
  const { full, memberById, me, apply } = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const comments = full.comments.filter(comment => comment.subjectId === subjectId);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    markSeen(subjectId);
    list.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [subjectId, comments.length]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await api.addComment(subjectKind, subjectId, text.trim());
      apply(current => ({ ...current, comments: [...current.comments, saved] }));
      setText("");
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  return (
    <section className="sheet-section thread">
      <h3>Dyskusja {comments.length ? `(${comments.length})` : ""}</h3>
      {comments.length === 0 ? (
        <p className="hint hint-small">Komentarze widzi cała grupa.</p>
      ) : (
        <ol className="thread-list" ref={list}>
          {comments.map(comment => {
            const mine = comment.authorId === me?.id;
            return (
              <li key={comment.id} className={mine ? "bubble bubble-mine" : "bubble"}>
                {!mine && <Avatar member={memberById.get(comment.authorId)} size={26} />}
                <span className="bubble-body">
                  {!mine && <strong>{memberById.get(comment.authorId)?.name}</strong>}
                  <span>{comment.text}</span>
                  <time dateTime={comment.at}>{time(comment.at)}</time>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <form className="thread-form" onSubmit={send}>
        <input value={text} onChange={event => setText(event.target.value)} placeholder="Napisz komentarz" maxLength={500} aria-label="Komentarz" />
        <button className="btn small primary" disabled={busy || !text.trim()}>
          Wyślij
        </button>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
