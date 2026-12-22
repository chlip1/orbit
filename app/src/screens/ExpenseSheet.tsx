import { useCallback, useId, useMemo, useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import { CREW_NAME } from "../groups";
import { todayIso } from "../ledger";
import { CATEGORIES, type Category, type Expense, type ExpenseDraft } from "../model";
import { centsToInput, formatMoney, parseMoney, splitEqually } from "../money";
import { useStore } from "../store";
import { CommentThread, CompactReceipt, LogList, ReceiptView } from "../trust";
import { Avatar, Keypad, MemberPicker, Segment, Sheet, useToast, useTypedKeys } from "../ui";

/** Wpis z klawiatury kwot: najwyżej dwa miejsca po przecinku i milion złotych. */
export function pressKey(current: string, key: string): string {
  if (key === "del") return current.slice(0, -1);
  if (key === ",") return current.includes(",") ? current : `${current || "0"},`;
  if (!/^\d$/.test(key)) return current;
  const [whole = "", fraction] = current.split(",");
  if (fraction !== undefined) return fraction.length >= 2 ? current : `${current}${key}`;
  if (whole === "0") return key;
  return whole.length >= 7 ? current : `${current}${key}`;
}

export function toggleMember(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function ExpenseSheet({
  expense,
  basketId: initialBasket = null,
  onClose,
}: {
  expense: Expense | null;
  basketId?: string | null;
  onClose: () => void;
}) {
  const { full, me, apply, groupId } = useStore();
  const toast = useToast();
  const formId = useId();
  const basketId = expense ? expense.basketId : initialBasket ?? (groupId && groupId !== "all" ? groupId : null);
  const basket = full.baskets.find(item => item.id === basketId);
  const members = useMemo(() => (basket ? full.members.filter(member => basket.memberIds.includes(member.id)) : full.members), [basket, full.members]);
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amountCents) : "");
  const [title, setTitle] = useState(expense?.title ?? "");
  const [category, setCategory] = useState<Category>(expense?.category ?? "food");
  const [date, setDate] = useState(expense?.date ?? todayIso());
  const payerId = expense?.payerId ?? me?.id ?? "";
  const [receiptKey, setReceiptKey] = useState<string | null>(expense?.receiptKey ?? null);
  const [mode, setMode] = useState<"equal" | "exact">(expense?.splitMode ?? "equal");
  const [included, setIncluded] = useState<Set<string>>(() => new Set(expense ? expense.shares.map(share => share.memberId) : members.map(member => member.id)));
  const [exact, setExact] = useState<Record<string, string>>(() =>
    Object.fromEntries((expense?.splitMode === "exact" ? expense.shares : []).map(share => [share.memberId, centsToInput(share.amountCents)])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const amountCents = parseMoney(amount) ?? 0;
  const canEdit = !expense || expense.payerId === me?.id;

  const press = useCallback((key: string) => setAmount(current => pressKey(current, key)), []);

  useTypedKeys(press, canEdit);

  const shares = useMemo(() => {
    if (mode === "equal") return splitEqually(amountCents, members.filter(member => included.has(member.id)).map(member => member.id));
    return members.map(member => ({ memberId: member.id, amountCents: parseMoney(exact[member.id] ?? "") ?? 0 })).filter(share => share.amountCents > 0);
  }, [mode, amountCents, members, included, exact]);

  const assigned = shares.reduce((sum, share) => sum + share.amountCents, 0);
  const remaining = amountCents - assigned;
  const invalidExact = mode === "exact" && members.some(member => (exact[member.id] ?? "") !== "" && parseMoney(exact[member.id]!) === null);
  const missing = amountCents <= 0 ? "Wpisz kwotę" : !title.trim() ? "Napisz, za co" : shares.length === 0 ? "Zaznacz osoby" : remaining !== 0 || invalidExact ? "Udziały muszą dać całą kwotę" : !receiptKey ? "Dodaj zdjęcie paragonu" : null;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (missing || !receiptKey) return;
    setBusy(true);
    setError(null);
    const draft: ExpenseDraft = { title: title.trim(), amountCents, payerId, date, category, splitMode: mode, shares, receiptKey, basketId };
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

  const perHead = mode === "equal" && shares.length > 0 && amountCents > 0 ? shares[shares.length - 1]!.amountCents : null;
  const payer = full.members.find(member => member.id === payerId);
  const paidBy = payerId === me?.id ? "Płacisz ty" : `Płaci ${payer?.name ?? "ktoś spoza grupy"}`;
  const splitNote =
    mode === "equal"
      ? perHead !== null
        ? `po ${formatMoney(perHead)} na osobę`
        : null
      : remaining === 0
        ? "wszystko rozdzielone"
        : remaining > 0
          ? `zostało ${formatMoney(remaining)}`
          : `za dużo o ${formatMoney(remaining)}`;

  return (
    <Sheet
      onClose={onClose}
      title={expense ? "Wydatek" : "Nowy wydatek"}
      closeLabel="Anuluj"
      aside={basket?.name ?? CREW_NAME}
      footer={
        canEdit ? (
          <button type="submit" form={formId} className="btn primary wide" disabled={Boolean(missing) || busy}>
            {busy ? "Zapisuję…" : missing ?? (expense ? `Zapisz ${formatMoney(amountCents)}` : `Dodaj ${formatMoney(amountCents)}`)}
          </button>
        ) : undefined
      }
    >
      <form id={formId} onSubmit={save} className="expense-form">
        <fieldset disabled={!canEdit || busy} className="stack">
          <p className={`amount-display${amount ? "" : " is-zero"}${canEdit ? " editing" : ""}`} aria-live="polite" aria-label={`Kwota ${amount || "0"} zł`}>
            <span className="num amount-value">{amount || "0"}</span>
            <span className="amount-cur">zł</span>
          </p>

          <input className="input title-input" value={title} onChange={event => setTitle(event.target.value)} placeholder="Za co?" maxLength={80} aria-label="Za co" />

          <div className="chips" role="radiogroup" aria-label="Kategoria">
            {CATEGORIES.map(item => (
              <button type="button" key={item.id} role="radio" aria-checked={category === item.id} className={category === item.id ? "chip on" : "chip"} onClick={() => setCategory(item.id)}>
                <Icon name={item.icon} />
                {item.label}
              </button>
            ))}
          </div>

          <div className="expense-meta">
            <label className="date-chip">
              <Icon name="calendar" />
              <span className="visually-hidden">Kiedy</span>
              <input type="date" value={date} onChange={event => setDate(event.target.value)} max={todayIso()} required />
            </label>
            {canEdit && <CompactReceipt value={receiptKey} onChange={setReceiptKey} required />}
          </div>
          {!canEdit && <ReceiptView receiptKey={receiptKey} label="Dowód zakupu" />}

          <div className="split">
            <div className="split-row">
              <span className="split-label" id={`${formId}-split`}>
                Dzielimy
              </span>
              <Segment
                className="seg-small split-mode"
                label="Sposób podziału"
                value={mode}
                onChange={setMode}
                options={[
                  ["equal", "Po równo"],
                  ["exact", "Kwotami"],
                ]}
              />
            </div>
            {mode === "equal" ? (
              <MemberPicker
                members={members}
                meId={me?.id}
                selected={included}
                multiple
                labelledBy={`${formId}-split`}
                onToggle={id => setIncluded(current => toggleMember(current, id))}
              />
            ) : (
              <ul className="exact" aria-labelledby={`${formId}-split`}>
                {members.map(member => (
                  <li key={member.id}>
                    <Avatar member={member} size={30} />
                    <label htmlFor={`exact-${member.id}`}>{member.id === me?.id ? "Ty" : member.name}</label>
                    <input
                      id={`exact-${member.id}`}
                      className="input num"
                      inputMode="decimal"
                      placeholder="0"
                      value={exact[member.id] ?? ""}
                      onChange={event => setExact(current => ({ ...current, [member.id]: event.target.value }))}
                      aria-invalid={(exact[member.id] ?? "") !== "" && parseMoney(exact[member.id]!) === null}
                    />
                    <span>zł</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="split-note" aria-live="polite">
              <span>
                {paidBy}
                {splitNote && ` · ${splitNote}`}
              </span>
              {mode === "exact" && remaining > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    const empty = members.filter(member => !(parseMoney(exact[member.id] ?? "") ?? 0));
                    if (!empty.length) return;
                    const split = splitEqually(remaining, empty.map(member => member.id));
                    setExact(current => ({ ...current, ...Object.fromEntries(split.map(share => [share.memberId, centsToInput(share.amountCents)])) }));
                  }}
                >
                  resztę po równo
                </button>
              )}
            </p>
          </div>

          {canEdit && (
            <Keypad onPress={press} />
          )}
        </fieldset>

        {!canEdit && <p className="hint">Zmienić go może tylko osoba, która zapłaciła.</p>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {canEdit &&
          expense &&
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

      {expense && <Disputes expense={expense} />}
      {expense && <CommentThread subjectKind="expense" subjectId={expense.id} />}
      {expense && (
        <section className="sheet-section">
          <h3>Historia zmian</h3>
          <LogList subjectId={expense.id} />
        </section>
      )}
    </Sheet>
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
