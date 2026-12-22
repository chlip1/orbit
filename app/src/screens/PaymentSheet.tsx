import { useCallback, useId, useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import { todayIso, type Transfer } from "../ledger";
import type { Payment } from "../model";
import { centsToInput, formatMoney, parseMoney, pressKey } from "../money";
import { useStore } from "../store";
import { CommentThread, CompactReceipt, LogList, ReceiptField, ReceiptView } from "../trust";
import { Avatar, dayLabel, Keypad, MemberPicker, Sheet, useToast, useTypedKeys } from "../ui";

export function PaymentSheet({ payment, basketId = null, onClose }: { payment: Payment | null; basketId?: string | null; onClose: () => void }) {
  if (payment) return <PaymentView payment={payment} onClose={onClose} />;
  return <PaymentForm basketId={basketId} onClose={onClose} />;
}

function PaymentView({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const { me, memberById, apply } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [proofKey, setProofKey] = useState<string | null>(payment.proofKey);
  const from = memberById.get(payment.fromId);
  const to = memberById.get(payment.toId);
  const pending = payment.status === "pending";
  const rejected = payment.status === "rejected";
  const confirmed = payment.status === "confirmed";
  const iGet = me?.id === payment.toId;
  const iPay = me?.id === payment.fromId;

  async function run(action: () => Promise<Payment | { id: string }>, removes: boolean, close = true) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      apply(current => ({
        ...current,
        payments: removes
          ? current.payments.filter(item => item.id !== payment.id)
          : current.payments.map(item => (item.id === payment.id ? (result as Payment) : item)),
      }));
      if (close) onClose();
      else setBusy(false);
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} title="Spłata">
      <div className="stack">
        <p className="move-people move-people-big">
          <Avatar member={from} size={56} />
          <svg className="move-arrow" viewBox="0 0 40 12" aria-hidden="true">
            <path d="M1 6h34m-6-5 6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <Avatar member={to} size={56} />
        </p>
        <p className="payment-summary">
          {from?.name} → {to?.name}: <strong>{formatMoney(payment.amountCents)}</strong>, {dayLabel(payment.date)}
        </p>
        <p className={pending ? "status-pill status-pending" : rejected ? "status-pill status-rejected" : "status-pill status-ok"}>
          {pending
            ? `Czeka, aż ${iGet ? "potwierdzisz" : `${to?.name} potwierdzi`} odbiór`
            : rejected
              ? `${iGet ? "Odrzucasz" : `${to?.name} odrzuca`}: pieniądze nie dotarły. Wyjaśnijcie w dyskusji niżej.`
              : "Odbiór potwierdzony"}
        </p>

        {rejected && iPay ? (
          <CompactReceipt value={proofKey} onChange={setProofKey} required={false} />
        ) : (
          (payment.proofKey || !confirmed) && <ReceiptView receiptKey={payment.proofKey} label="Potwierdzenie przelewu" />
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        {pending && iGet && (
          <div className="actions">
            <button type="button" className="btn danger" disabled={busy} onClick={() => run(() => api.rejectPayment(payment.id), false, false)}>
              Nie dotarło
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => api.confirmPayment(payment.id), false)}>
              Potwierdzam odbiór
            </button>
          </div>
        )}
        {rejected && iGet && (
          <div className="actions">
            <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => api.confirmPayment(payment.id), false)}>
              Jednak dotarło
            </button>
          </div>
        )}
        {(pending || rejected) && iPay && (
          <div className="actions">
            <button type="button" className="btn" disabled={busy} onClick={() => run(() => api.deletePayment(payment.id), true)}>
              Wycofaj spłatę
            </button>
            {rejected && (
              <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => api.resubmitPayment(payment.id, proofKey), false)}>
                Wyślij ponownie
              </button>
            )}
          </div>
        )}
        {confirmed && iPay && (
          <div className="actions">
            {confirmUndo ? (
              <button type="button" className="btn danger" disabled={busy} onClick={() => run(() => api.deletePayment(payment.id), true)}>
                Na pewno cofnij, wrócę do długu
              </button>
            ) : (
              <button type="button" className="link link-danger" onClick={() => setConfirmUndo(true)}>
                Cofnij spłatę
              </button>
            )}
          </div>
        )}
        {confirmed && iGet && <p className="hint">Potwierdzonej spłaty odbiorca nie może już usunąć. Cofnąć ją może tylko {from?.name}.</p>}

        <CommentThread subjectKind="payment" subjectId={payment.id} />

        <section className="sheet-section">
          <h3>Historia zmian</h3>
          <LogList subjectId={payment.id} />
        </section>
      </div>
    </Sheet>
  );
}

function PaymentForm({ basketId: initialBasket, onClose }: { basketId: string | null; onClose: () => void }) {
  const { full, me, apply, groupId } = useStore();
  const basketId = initialBasket ?? (groupId && groupId !== "all" ? groupId : null);
  const basket = full.baskets.find(item => item.id === basketId);
  const people = basket ? full.members.filter(member => basket.memberIds.includes(member.id)) : full.members;
  const [fromId, setFromId] = useState(me?.id ?? "");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayIso());
  const [proofKey, setProofKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountCents = parseMoney(amount) ?? 0;
  const involvesMe = me && (fromId === me.id || toId === me.id);
  const iPay = me?.id === fromId;
  const ready = fromId && toId && fromId !== toId && amountCents > 0 && involvesMe;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await api.createPayment({ fromId, toId, amountCents, date, proofKey, basketId });
      apply(current => ({ ...current, payments: [...current.payments, saved] }));
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} title="Wpisz spłatę">
      <form className="stack" onSubmit={save}>
        <label className="amount-field">
          <span className="visually-hidden">Kwota</span>
          <input inputMode="decimal" placeholder="0" value={amount} onChange={event => setAmount(event.target.value)} autoFocus />
          <span className="amount-currency">zł</span>
        </label>
        <div className="field">
          <span>Kto oddał</span>
          <MemberPicker members={people} selected={new Set([fromId])} onToggle={setFromId} multiple={false} />
        </div>
        <div className="field">
          <span>Komu</span>
          <MemberPicker members={people.filter(member => member.id !== fromId)} selected={new Set([toId])} onToggle={setToId} multiple={false} />
        </div>
        <label className="field">
          <span>Kiedy</span>
          <input type="date" value={date} max={todayIso()} onChange={event => setDate(event.target.value)} required />
        </label>
        {iPay && (
          <ReceiptField
            value={proofKey}
            onChange={setProofKey}
            label="Potwierdzenie przelewu (opcjonalnie)"
            hint="Zrzut ekranu z BLIK-a albo przelewu przyspiesza potwierdzenie."
          />
        )}
        {fromId && toId && !involvesMe && <p className="hint">Możesz wpisać tylko spłatę, w której oddajesz albo dostajesz pieniądze.</p>}
        {ready && (
          <p className="hint">
            {iPay
              ? "Spłata zacznie się liczyć, gdy odbiorca potwierdzi, że dostał pieniądze."
              : "Wpisujesz, że pieniądze dotarły, więc spłata liczy się od razu."}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn primary" disabled={!ready || busy}>
            {busy ? "Zapisuję…" : iPay ? "Wyślij do potwierdzenia" : "Zapisz spłatę"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/**
 * Spłata konkretnego długu: kwota wpisana z góry (można zmniejszyć na część), kierunek i grupa z długu.
 * Dłużnik może dodać zrzut przelewu; spłata czeka wtedy na potwierdzenie odbiorcy.
 */
export function SettleSheet({ transfer, onClose }: { transfer: Transfer; onClose: () => void }) {
  const { me, memberById, apply } = useStore();
  const toast = useToast();
  const formId = useId();
  const [amount, setAmount] = useState(centsToInput(transfer.amountCents));
  const [typing, setTyping] = useState(false);
  const [untouched, setUntouched] = useState(true);
  const [proofKey, setProofKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const iPay = me?.id === transfer.fromId;
  const other = memberById.get(iPay ? transfer.toId : transfer.fromId);
  const amountCents = parseMoney(amount) ?? 0;
  const half = Math.round(transfer.amountCents / 2);
  const tooMuch = amountCents > transfer.amountCents;
  const ready = amountCents > 0 && !tooMuch && !uploading;

  const press = useCallback(
    (key: string) => {
      setAmount(current => pressKey(untouched ? "" : current, key));
      setUntouched(false);
    },
    [untouched],
  );
  useTypedKeys(press, typing && !busy);

  const pick = (cents: number) => {
    setAmount(centsToInput(cents));
    setUntouched(true);
    setTyping(false);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await api.createPayment({
        fromId: transfer.fromId,
        toId: transfer.toId,
        amountCents,
        date: todayIso(),
        proofKey,
        basketId: transfer.basketId,
      });
      apply(current => ({ ...current, payments: [...current.payments, saved] }));
      toast(iPay ? "Wysłane do potwierdzenia." : "Odbiór zapisany.");
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet
      onClose={onClose}
      title={iPay ? "Oddajesz" : "Dostajesz zwrot"}
      closeLabel="Anuluj"
      footer={
        <>
          {typing && <Keypad onPress={press} />}
          <button type="submit" form={formId} className="btn primary wide" disabled={!ready || busy}>
            {busy ? "Zapisuję…" : uploading ? "Wgrywam zdjęcie…" : tooMuch ? `Dług to ${formatMoney(transfer.amountCents)}` : amountCents === 0 ? "Wpisz kwotę" : iPay ? `Oddaję ${formatMoney(amountCents)}` : `Potwierdzam ${formatMoney(amountCents)}`}
          </button>
        </>
      }
    >
      <form id={formId} className="settle-form" onSubmit={save}>
        <p className="settle-who">
          <Avatar member={memberById.get(transfer.fromId)} size={52} />
          <Icon name="arrow" />
          <Avatar member={memberById.get(transfer.toId)} size={52} />
        </p>
        <button
          type="button"
          className={`amount-display${amount ? "" : " is-zero"}${typing ? " editing" : ""}${typing && untouched ? " selected" : ""}`}
          onClick={() => {
            setTyping(true);
            setUntouched(true);
          }}
          aria-label={`Kwota ${amount || "0"} zł. Zmień`}
        >
          <small>{iPay ? `Dla: ${other?.name ?? "ktoś"}` : `Od: ${other?.name ?? "ktoś"}`}</small>
          <span className="amount-line">
            <span className="num amount-value">{amount || "0"}</span>
            <span className="amount-cur">zł</span>
          </span>
        </button>
        <div className="settle-parts">
          <button type="button" className={!typing && amountCents === transfer.amountCents ? "chip on" : "chip"} onClick={() => pick(transfer.amountCents)}>
            Całość
          </button>
          <button type="button" className={!typing && amountCents === half ? "chip on" : "chip"} onClick={() => pick(half)}>
            Połowa
          </button>
          <button type="button" className={typing || (amountCents !== transfer.amountCents && amountCents !== half) ? "chip on" : "chip"} onClick={() => setTyping(true)}>
            Inna kwota
          </button>
        </div>
        {iPay && (
          <div className="expense-meta">
            <CompactReceipt value={proofKey} onChange={setProofKey} required={false} onBusy={setUploading} label="zrzut przelewu" />
          </div>
        )}
        <p className="hint settle-hint">{iPay ? `Dług zniknie, gdy ${other?.name ?? "druga osoba"} potwierdzi odbiór.` : "Potwierdzasz, że pieniądze dotarły, więc dług zmaleje od razu."}</p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Sheet>
  );
}
