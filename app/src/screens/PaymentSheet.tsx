import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api";
import { todayIso, type Transfer } from "../ledger";
import type { Payment } from "../model";
import { centsToInput, formatMoney, parseMoney } from "../money";
import { useStore } from "../store";
import { CommentThread, CompactReceipt, LogList, ReceiptField, ReceiptView } from "../trust";
import { Avatar, dayLabel, MemberPicker, Sheet } from "../ui";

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
  const [amount, setAmount] = useState(centsToInput(transfer.amountCents));
  const [proofKey, setProofKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const iPay = me?.id === transfer.fromId;
  const from = memberById.get(transfer.fromId);
  const to = memberById.get(transfer.toId);
  const amountCents = parseMoney(amount) ?? 0;
  const tooMuch = amountCents > transfer.amountCents;
  const ready = amountCents > 0 && !tooMuch;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready) return;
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
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Sheet onClose={onClose} title={iPay ? `Spłata dla: ${to?.name}` : `Odbiór od: ${from?.name}`}>
      <form className="stack" onSubmit={save}>
        <p className="settle-debt">
          {iPay ? "Wisisz" : `${from?.name} wisi ci`} <strong>{formatMoney(transfer.amountCents)}</strong>
        </p>
        <label className="amount-field">
          <span className="visually-hidden">Kwota spłaty</span>
          <input inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} aria-invalid={tooMuch || (amount !== "" && parseMoney(amount) === null)} />
          <span className="amount-currency">zł</span>
        </label>
        <div className="chips">
          <button type="button" className={amountCents === transfer.amountCents ? "chip on" : "chip"} onClick={() => setAmount(centsToInput(transfer.amountCents))}>
            Całość
          </button>
          <button type="button" className={amountCents === Math.round(transfer.amountCents / 2) ? "chip on" : "chip"} onClick={() => setAmount(centsToInput(Math.round(transfer.amountCents / 2)))}>
            Połowa
          </button>
        </div>
        {tooMuch && <p className="form-error">To więcej niż dług ({formatMoney(transfer.amountCents)}).</p>}
        {iPay && <CompactReceipt value={proofKey} onChange={setProofKey} required={false} />}
        <p className="hint">
          {iPay ? `Spłata zacznie się liczyć, gdy ${to?.name} potwierdzi odbiór.` : "Potwierdzasz, że pieniądze dotarły, więc spłata liczy się od razu."}
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="btn primary" disabled={!ready || busy}>
            {busy ? "Zapisuję…" : iPay ? `Oddaję ${formatMoney(amountCents)}` : `Potwierdzam odbiór ${formatMoney(amountCents)}`}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
