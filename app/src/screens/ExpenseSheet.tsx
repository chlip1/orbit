import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import { CREW_NAME } from "../groups";
import { daysBetween, todayIso } from "../ledger";
import { DEFAULT_CATEGORY, type Expense, type ExpenseDraft, type Member } from "../model";
import { centsToInput, formatMoney, parseMoney, pressKey } from "../money";
import { sharesOf, shareRest, startSplit, switchMode, toggleMember, type Split } from "../split";
import { useStore } from "../store";
import { CommentThread, CompactReceipt, LogList, ReceiptView } from "../trust";
import { Avatar, dayLabel, Keypad, Segment, Sheet, useToast, useTypedKeys } from "../ui";

const AMOUNT = "amount";

export function dateWord(iso: string, today = todayIso()): string {
  if (iso === today) return "Dziś";
  if (iso < today && daysBetween(iso, today) === 1) return "Wczoraj";
  return dayLabel(iso);
}

export function ExpenseSheet({ expense, basketId: initialBasket = null, onClose }: { expense: Expense | null; basketId?: string | null; onClose: () => void }) {
  const { full, me, groupId } = useStore();
  const basketId = expense ? expense.basketId : initialBasket ?? (groupId && groupId !== "all" ? groupId : null);
  const basket = full.baskets.find(item => item.id === basketId);
  const groupName = basket?.name ?? CREW_NAME;
  const members = useMemo(() => (basket ? full.members.filter(member => basket.memberIds.includes(member.id)) : full.members), [basket, full.members]);
  if (expense && expense.payerId !== me?.id) return <ExpenseView expense={expense} groupName={groupName} onClose={onClose} />;
  return <ExpenseForm expense={expense} basketId={basketId} groupName={groupName} members={members} onClose={onClose} />;
}

function ExpenseForm({ expense, basketId, groupName, members, onClose }: { expense: Expense | null; basketId: string | null; groupName: string; members: Member[]; onClose: () => void }) {
  const { me, apply } = useStore();
  const toast = useToast();
  const formId = useId();
  const ids = useMemo(() => members.map(member => member.id), [members]);
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amountCents) : "");
  const [title, setTitle] = useState(expense?.title ?? "");
  const [date, setDate] = useState(expense?.date ?? todayIso());
  const [receiptKey, setReceiptKey] = useState<string | null>(expense?.receiptKey ?? null);
  const [uploading, setUploading] = useState(false);
  const [split, setSplit] = useState<Split>(() => startSplit(expense, ids));
  const [field, setField] = useState<string | null>(expense ? null : AMOUNT);
  const [untouched, setUntouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const receiptInput = useRef<HTMLInputElement>(null);

  const amountCents = parseMoney(amount) ?? 0;
  const shares = useMemo(() => sharesOf(split, amountCents, ids), [split, amountCents, ids]);
  const rest = amountCents - shares.reduce((sum, share) => sum + share.amountCents, 0);

  const press = useCallback(
    (key: string) => {
      if (!field) return;
      if (field === AMOUNT) setAmount(current => pressKey(current, key));
      else setSplit(current => ({ ...current, exact: { ...current.exact, [field]: pressKey(untouched ? "" : current.exact[field] ?? "", key) } }));
      setUntouched(false);
    },
    [field, untouched],
  );
  useTypedKeys(press, field !== null && !busy);

  const edit = (next: string) => {
    setField(next);
    setUntouched(next !== AMOUNT);
  };

  const next: { label: string; run?: () => void } | null =
    amountCents <= 0
      ? { label: "Wpisz kwotę", ...(field !== AMOUNT && { run: () => edit(AMOUNT) }) }
      : !title.trim()
        ? { label: "Napisz, za co", run: () => titleInput.current?.focus() }
        : shares.length === 0
          ? { label: "Zaznacz, kto się składa" }
          : rest !== 0
            ? { label: rest > 0 ? `Rozdziel jeszcze ${formatMoney(rest)}` : `Rozdzielone o ${formatMoney(rest)} za dużo` }
            : uploading
              ? { label: "Wgrywam zdjęcie…" }
              : !receiptKey
                ? { label: "Dodaj zdjęcie paragonu", run: () => receiptInput.current?.click() }
                : null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (next || busy || !receiptKey || !me) return;
    setBusy(true);
    setError(null);
    const draft: ExpenseDraft = {
      title: title.trim(),
      amountCents,
      payerId: expense?.payerId ?? me.id,
      date,
      category: expense?.category ?? DEFAULT_CATEGORY,
      splitMode: split.mode,
      shares,
      receiptKey,
      basketId,
    };
    try {
      const saved = expense ? await api.updateExpense(expense.id, draft) : await api.createExpense(draft);
      apply(current => ({ ...current, expenses: [...current.expenses.filter(item => item.id !== saved.id), saved] }));
      toast(expense ? "Zapisane." : `Dodane: ${formatMoney(saved.amountCents)}`);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  async function remove() {
    if (!expense) return;
    setBusy(true);
    try {
      await api.deleteExpense(expense.id);
      apply(current => ({ ...current, expenses: current.expenses.filter(item => item.id !== expense.id) }));
      toast("Wydatek usunięty.");
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet
      onClose={onClose}
      title={expense ? "Wydatek" : "Nowy wydatek"}
      closeLabel="Anuluj"
      aside={groupName}
      footer={
        <>
          {field && <Keypad onPress={press} />}
          {next ? (
            <button type="button" key="next" className="btn wide" onClick={next.run} disabled={!next.run || busy}>
              {next.label}
            </button>
          ) : (
            <button type="submit" key="save" form={formId} className="btn primary wide" disabled={busy}>
              {busy ? "Zapisuję…" : `${expense ? "Zapisz" : "Dodaj"} ${formatMoney(amountCents)}`}
            </button>
          )}
        </>
      }
    >
      <form id={formId} onSubmit={save} className="expense-form">
        <button type="button" className={`amount-display${amount ? "" : " is-zero"}${field === AMOUNT ? " editing" : ""}`} onClick={() => edit(AMOUNT)} aria-label={`Płacisz ${amount || "0"} zł. Zmień kwotę`}>
          <small>Płacisz</small>
          <span className="amount-line">
            <span className="num amount-value">{amount || "0"}</span>
            <span className="amount-cur">zł</span>
          </span>
        </button>

        <input
          ref={titleInput}
          className="input title-input"
          value={title}
          onChange={event => setTitle(event.target.value)}
          onFocus={() => setField(null)}
          placeholder="Za co?"
          maxLength={80}
          enterKeyHint="done"
          autoComplete="off"
          aria-label="Za co"
        />

        <div className="expense-meta">
          <DateChip value={date} onChange={setDate} />
          <CompactReceipt value={receiptKey} onChange={setReceiptKey} required inputRef={receiptInput} onBusy={setUploading} />
        </div>

        <SplitEditor
          split={split}
          onChange={setSplit}
          amountCents={amountCents}
          rest={rest}
          members={members}
          meId={me?.id}
          field={field}
          untouched={untouched}
          onEdit={edit}
          onMode={mode => {
            setSplit(current => switchMode(current, mode, amountCents, ids));
            if (field !== AMOUNT) setField(null);
          }}
        />

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {expense &&
          (confirmDelete ? (
            <button type="button" className="btn danger wide" onClick={remove} disabled={busy}>
              Na pewno usuń
            </button>
          ) : (
            <button type="button" className="link link-danger center-link" onClick={() => setConfirmDelete(true)}>
              Usuń wydatek
            </button>
          ))}
      </form>
      {expense && <Aftermath expense={expense} />}
    </Sheet>
  );
}

function DateChip({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <label className="date-chip">
      <Icon name="calendar" />
      <span aria-hidden="true">{dateWord(value)}</span>
      <input
        type="date"
        aria-label="Kiedy"
        value={value}
        max={todayIso()}
        onChange={event => event.target.value && onChange(event.target.value)}
        onClick={event => {
          try {
            event.currentTarget.showPicker();
          } catch {
            return;
          }
        }}
      />
    </label>
  );
}

/** The only place that shows and sets the split: one row per person with what they pay. */
function SplitEditor({
  split,
  onChange,
  onMode,
  amountCents,
  rest,
  members,
  meId,
  field,
  untouched,
  onEdit,
}: {
  split: Split;
  onChange: (update: (split: Split) => Split) => void;
  onMode: (mode: Split["mode"]) => void;
  amountCents: number;
  rest: number;
  members: Member[];
  meId: string | undefined;
  field: string | null;
  untouched: boolean;
  onEdit: (memberId: string) => void;
}) {
  const ids = members.map(member => member.id);
  const amounts = new Map(sharesOf(split, amountCents, ids).map(share => [share.memberId, share.amountCents]));
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [field]);
  const nameOf = (member: Member) => (member.id === meId ? "Ty" : member.name);
  return (
    <section className="split" aria-label="Podział">
      <div className="split-head">
        <h3>Podział</h3>
        <Segment
          className="seg-small"
          label="Sposób podziału"
          value={split.mode}
          onChange={onMode}
          options={[
            ["equal", "Po równo"],
            ["exact", "Kwotami"],
          ]}
        />
      </div>
      {split.mode === "exact" && amountCents > 0 && (
        <p className={`split-rest${rest < 0 ? " neg" : rest === 0 ? " done" : ""}`} role="status">
          {rest === 0 ? (
            <span>
              <Icon name="check" /> Suma się zgadza
            </span>
          ) : (
            <span>
              {rest > 0 ? "Zostało" : "Za dużo o"} <b className="num">{formatMoney(rest)}</b>
            </span>
          )}
          {rest > 0 && (
            <button type="button" className="link" onClick={() => onChange(current => shareRest(current, amountCents, ids))}>
              Rozdziel po równo
            </button>
          )}
        </p>
      )}
      <ul className="split-list">
        {members.map(member => {
          if (split.mode === "equal") {
            const on = split.included.has(member.id);
            return (
              <li key={member.id}>
                <button type="button" role="checkbox" aria-checked={on} data-pick={member.id} className={`split-person${on ? " on" : ""}`} onClick={() => onChange(current => toggleMember(current, member.id))}>
                  <i className="split-check">{on && <Icon name="check" />}</i>
                  <Avatar member={member} size={32} />
                  <b>{nameOf(member)}</b>
                  {on ? <span className={`num${amountCents === 0 ? " muted" : ""}`}>{formatMoney(amounts.get(member.id) ?? 0)}</span> : <span className="muted">bez udziału</span>}
                </button>
              </li>
            );
          }
          const typed = split.exact[member.id] ?? "";
          const editing = field === member.id;
          return (
            <li key={member.id}>
              <button
                type="button"
                ref={editing ? active : undefined}
                data-amount={member.id}
                className={`split-person${typed ? " on" : ""}${editing ? " editing" : ""}${editing && untouched && typed ? " selected" : ""}`}
                aria-pressed={editing}
                aria-label={`${nameOf(member)}: ${typed || "0"} zł. Zmień`}
                onClick={() => onEdit(member.id)}
              >
                <Avatar member={member} size={32} />
                <b>{nameOf(member)}</b>
                <span className="split-amount num">
                  <span>{typed || "0"}</span> zł
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ExpenseView({ expense, groupName, onClose }: { expense: Expense; groupName: string; onClose: () => void }) {
  const { me, memberById } = useStore();
  const payer = memberById.get(expense.payerId);
  const shares = expense.shares.filter(share => share.amountCents > 0).sort((a, b) => Number(b.memberId === me?.id) - Number(a.memberId === me?.id));
  return (
    <Sheet onClose={onClose} title="Wydatek" aside={groupName}>
      <div className="expense-form">
        <div className="amount-display">
          <small>Płaci {payer?.name ?? "ktoś spoza grupy"}</small>
          <span className="amount-line">
            <span className="num amount-value">{centsToInput(expense.amountCents)}</span>
            <span className="amount-cur">zł</span>
          </span>
          <b className="expense-title">{expense.title}</b>
          <small>{dateWord(expense.date)}</small>
        </div>
        <section className="split" aria-label="Podział">
          <div className="split-head">
            <h3>Podział</h3>
            <span className="muted">{expense.splitMode === "equal" ? "po równo" : "kwotami"}</span>
          </div>
          <ul className="split-list">
            {shares.map(share => (
              <li key={share.memberId} className={`split-person on${share.memberId === me?.id ? " is-me" : ""}`}>
                <Avatar member={memberById.get(share.memberId)} size={32} />
                <b>{share.memberId === me?.id ? "Ty" : memberById.get(share.memberId)?.name ?? "ktoś"}</b>
                <span className="num">{formatMoney(share.amountCents)}</span>
              </li>
            ))}
          </ul>
        </section>
        <ReceiptView receiptKey={expense.receiptKey} label="Paragon" />
        <p className="hint">Zmienić ten wydatek może tylko osoba, która zapłaciła.</p>
      </div>
      <Aftermath expense={expense} />
    </Sheet>
  );
}

function Aftermath({ expense }: { expense: Expense }) {
  return (
    <>
      <Disputes expense={expense} />
      <CommentThread subjectKind="expense" subjectId={expense.id} />
      <section className="sheet-section">
        <h3>Historia zmian</h3>
        <LogList subjectId={expense.id} />
      </section>
    </>
  );
}

function Disputes({ expense }: { expense: Expense }) {
  const { me, memberById, apply } = useStore();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const involved = Boolean(me && expense.payerId !== me.id && expense.shares.some(share => share.memberId === me.id && share.amountCents > 0));
  const mine = expense.disputes.find(dispute => dispute.memberId === me?.id);
  if (!involved && expense.disputes.length === 0) return null;

  async function run(action: () => Promise<Expense>) {
    setBusy(true);
    setError(null);
    try {
      const saved = await action();
      apply(current => ({ ...current, expenses: current.expenses.map(item => (item.id === saved.id ? saved : item)) }));
      setReason("");
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(false);
  }

  return (
    <section className="sheet-section dispute">
      <h3>Sprzeciwy</h3>
      {expense.disputes.length > 0 ? (
        <>
          <p className="dispute-banner">Ten wydatek jest zakwestionowany i nie liczy się do sald, dopóki sprawa się nie wyjaśni.</p>
          <ul className="dispute-list">
            {expense.disputes.map(dispute => (
              <li key={dispute.memberId}>
                <Avatar member={memberById.get(dispute.memberId)} size={28} />
                <span>
                  <strong>{dispute.memberId === me?.id ? "Ty" : memberById.get(dispute.memberId)?.name}</strong>: {dispute.reason}
                </span>
              </li>
            ))}
          </ul>
          {expense.payerId === me?.id && (
            <>
              <p className="hint">Wyjaśnij w dyskusji i poproś o przywrócenie. Poprawka wydatku też zdejmuje sprzeciwy.</p>
              {expense.restoreRequestedAt ? (
                <p className="status-pill status-pending">Prośba o przywrócenie wysłana, czekamy na odpowiedź</p>
              ) : (
                <button type="button" className="btn" disabled={busy} onClick={() => run(() => api.requestRestore(expense.id))}>
                  Poproś o przywrócenie
                </button>
              )}
            </>
          )}
          {mine && expense.restoreRequestedAt && expense.restoreRequestedAt > mine.at && (
            <p className="dispute-banner dispute-banner-soft">
              {memberById.get(expense.payerId)?.name} prosi o przywrócenie tego wydatku. Przeczytaj dyskusję niżej.
            </p>
          )}
        </>
      ) : (
        <p className="hint">Zakwestionowany wydatek nie liczy się do sald, dopóki sprawa się nie wyjaśni.</p>
      )}
      {involved &&
        (mine ? (
          <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => api.undisputeExpense(expense.id))}>
            Przywróć wydatek (wycofuję sprzeciw)
          </button>
        ) : (
          <form
            className="stack"
            onSubmit={event => {
              event.preventDefault();
              if (reason.trim().length >= 3) void run(() => api.disputeExpense(expense.id, reason.trim()));
            }}
          >
            <label className="field">
              <span>Co się nie zgadza</span>
              <input value={reason} onChange={event => setReason(event.target.value)} maxLength={200} />
            </label>
            <button className="btn danger" disabled={busy || reason.trim().length < 3}>
              Kwestionuję ten wydatek
            </button>
          </form>
        ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
