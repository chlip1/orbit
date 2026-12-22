import { useContext, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import type { GroupSummary } from "../groups";
import { counted, debtorRanking, type Transfer } from "../ledger";
import { formatMoney } from "../money";
import { useStore } from "../store";
import { seenAt } from "../trust";
import { Amount, Avatar, dayLabel, Empty, MoneyParts, peopleWord, Row, SectionHead } from "../ui";
import { GroupHeader } from "./GroupHeader";
import { ActivityRow, EditContext } from "./History";

const transferKey = (transfer: Transfer) => `${transfer.basketId ?? "all"}-${transfer.fromId}-${transfer.toId}`;

const VERB = (cents: number) => (cents < 0 ? "Wisisz" : cents > 0 ? "Należy ci się" : "Jesteś na zero");

function CrewArc({ meId }: { meId: string }) {
  const { snapshot, stats } = useStore();
  const others = snapshot.members.filter(member => member.id !== meId).slice(0, 5);
  if (others.length === 0) return null;
  return (
    <div className="crew-arc" aria-hidden="true">
      <svg viewBox="0 0 100 50" preserveAspectRatio="none">
        <path d="M8 50A42 40 0 0 1 92 50" />
      </svg>
      {others.map((member, index) => {
        const angle = Math.PI + (others.length === 1 ? 0.5 : index / (others.length - 1)) * Math.PI;
        const balance = stats.get(member.id)?.balanceCents ?? 0;
        return (
          <span key={member.id} className="node" style={{ left: `${50 + Math.cos(angle) * 40}%`, top: `${100 + Math.sin(angle) * 78}%` }}>
            <Avatar member={member} size={36} />
            <small className={`num ${balance < 0 ? "neg" : balance > 0 ? "pos" : ""}`}>{balance === 0 ? "0" : `${balance > 0 ? "+" : "−"}${formatMoney(balance).replace(" zł", "")}`}</small>
          </span>
        );
      })}
    </div>
  );
}

function Hero({ onHistory, onAdd }: { onHistory: () => void; onAdd: () => void }) {
  const { me, stats, transfers, memberById, snapshot } = useStore();
  const { settle } = useContext(EditContext);
  if (!me) return null;
  const mine = stats.get(me.id);
  const balance = mine?.balanceCents ?? 0;
  const outgoing = transfers.filter(transfer => transfer.fromId === me.id);
  const incoming = transfers.filter(transfer => transfer.toId === me.id);
  const pending = (transfer: Transfer) =>
    snapshot.payments.some(payment => payment.status === "pending" && payment.fromId === transfer.fromId && payment.toId === transfer.toId && (payment.basketId ?? null) === transfer.basketId);
  const first = outgoing[0];
  const name = (id: string) => memberById.get(id)?.name ?? "ktoś";
  const hint = first
    ? outgoing.length === 1
      ? `${name(first.toId)} czeka na ${formatMoney(first.amountCents)}. Po spłacie jesteś na zero.`
      : `Oddajesz ${outgoing.length} osobom, każdemu osobno.`
    : incoming.length
      ? incoming.length === 1
        ? `${name(incoming[0]!.fromId)} odda ci ${formatMoney(incoming[0]!.amountCents)}.`
        : `${incoming.length} osoby oddadzą ci razem ${formatMoney(incoming.reduce((sum, transfer) => sum + transfer.amountCents, 0))}.`
      : "Nikomu nic nie wisisz i nikt nie wisi tobie.";
  return (
    <section className={`hero tone-${balance < 0 ? "neg" : balance > 0 ? "pos" : "zero"}`} aria-live="polite">
      <CrewArc meId={me.id} />
      <p className="hero-verb">{VERB(balance)}</p>
      <p className="hero-amount num">
        <MoneyParts cents={balance} />
      </p>
      {mine && mine.owesCents > 0 && mine.owedCents > 0 && (
        <p className="hero-split">
          Wiszą ci <b className="num">{formatMoney(mine.owedCents)}</b>, ty wisisz <b className="num">{formatMoney(mine.owesCents)}</b>
        </p>
      )}
      <p className="hero-hint">{hint}</p>
      <div className="hero-actions">
        {first && !pending(first) ? (
          <button type="button" className="btn primary" onClick={() => settle(first)}>
            Oddaję
          </button>
        ) : incoming[0] && !pending(incoming[0]) ? (
          <button type="button" className="btn primary" onClick={() => settle(incoming[0]!)}>
            Odebrane
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={onAdd}>
            <Icon name="plus" /> Wydatek
          </button>
        )}
        <button type="button" className="btn ghost" onClick={onHistory}>
          Historia
        </button>
      </div>
    </section>
  );
}

/** Ekran grupy: saldo, kto komu, wydatki i wszystko, co dotyczy tylko jej członków. */
export function GroupScreen({ groups, onAdd }: { groups: GroupSummary[]; onAdd: () => void }) {
  const { me, transfers, snapshot, group, groupId, admin, stats } = useStore();
  const { editBasket } = useContext(EditContext);
  const [trip, setTrip] = useState<{ title: string; from: string } | null>(null);
  useEffect(() => {
    if (!group) return;
    api.trip(group.id).then(setTrip).catch(() => setTrip(null));
  }, [group]);

  const base = `#/g/${groupId}`;
  const empty = snapshot.expenses.length === 0 && snapshot.payments.length === 0;
  const sorted = useMemo(() => [...transfers].sort((a, b) => Number(b.fromId === me?.id || b.toId === me?.id) - Number(a.fromId === me?.id || a.toId === me?.id)), [transfers, me]);
  const total = counted(snapshot).expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
  const recent = useMemo(
    () =>
      [
        ...snapshot.expenses.map(value => ({ kind: "expense" as const, value })),
        ...snapshot.payments.map(value => ({ kind: "payment" as const, value })),
      ]
        .sort((a, b) => b.value.date.localeCompare(a.value.date) || b.value.createdAt.localeCompare(a.value.createdAt))
        .slice(0, 8),
    [snapshot],
  );
  const days = [...new Set(recent.map(item => item.value.date))];
  const debtorDays = debtorRanking(stats).find(row => row.memberId === me?.id)?.daysInDebt ?? 0;
  if (!me) return null;

  return (
    <div className="page page-wide group">
      <GroupHeader
        view="board"
        groups={groups}
        meta={
          <>
            {peopleWord(snapshot.members.length)}
            {!empty && (
              <>
                {" "}
                · wydane <span className="num">{formatMoney(total)}</span>
              </>
            )}
            {debtorDays > 0 && ` · wisisz od ${debtorDays} dni`}
          </>
        }
      />

      <Inbox />

      {empty ? (
        <Empty
          title="Nikt jeszcze nic nie zapłacił"
          actions={
            <button type="button" className="btn primary" onClick={onAdd}>
              <Icon name="plus" /> Dodaj pierwszy wydatek
            </button>
          }
        />
      ) : (
        <div className="cols">
          <div>
            <Hero onHistory={() => (window.location.hash = `${base}/historia`)} onAdd={onAdd} />
            <section className="sec">
              <SectionHead title="Kto komu">
                <span className="sec-meta">parami</span>
              </SectionHead>
              {sorted.length === 0 ? (
                <div className="list">
                  <p className="list-empty">Wszyscy są kwita.</p>
                </div>
              ) : (
                <ul className="list settle">
                  {sorted.map(transfer => (
                    <TransferRow key={transferKey(transfer)} transfer={transfer} />
                  ))}
                </ul>
              )}
            </section>
          </div>
          <div>
            <section className="sec">
              <SectionHead title="Wydatki">
                <a className="link" href={`${base}/historia`}>
                  Wszystkie
                </a>
              </SectionHead>
              {days.map(day => (
                <div key={day} className="day-group">
                  <h3>{dayLabel(day)}</h3>
                  <ul className="list expenses">
                    {recent
                      .filter(item => item.value.date === day)
                      .map(item => (
                        <ActivityRow key={item.value.id} item={item} />
                      ))}
                  </ul>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {(trip || (admin && group)) && (
        <section className="sec">
          <SectionHead title="Grupa" />
          <div className="rows">
            {trip && <Row icon="mountain" label="Plan wyjazdu" hint={trip.title} href={`${base}/plan`} end={<span className="num">{Math.max(0, Math.ceil((Date.parse(`${trip.from}T12:00:00`) - Date.now()) / 86_400_000))} dni</span>} />}
            {admin && group && <Row icon="edit" label="Edytuj grupę" hint="nazwa i skład" onClick={() => editBasket(group)} />}
          </div>
        </section>
      )}
    </div>
  );
}

/** Sprawy, które czekają na mnie: spłaty do potwierdzenia i sprzeciwy do moich wydatków. */
export function Inbox() {
  const { snapshot, me, memberById, apply } = useStore();
  const { openPayment, editExpense } = useContext(EditContext);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const toConfirm = snapshot.payments.filter(payment => payment.status === "pending" && payment.toId === me.id);
  const disputed = snapshot.expenses.filter(expense => expense.payerId === me.id && expense.disputes.length > 0);
  // moje spłaty, które ktoś odrzucił („nie dotarło”)
  const rejected = snapshot.payments.filter(payment => payment.status === "rejected" && payment.fromId === me.id);
  // płacący prosi mnie o przywrócenie wydatku, który zakwestionowałem
  const restore = snapshot.expenses.filter(expense => {
    const mine = expense.disputes.find(dispute => dispute.memberId === me.id);
    return mine && expense.restoreRequestedAt && expense.restoreRequestedAt > mine.at;
  });
  // nowe komentarze w sprawach, które mnie dotyczą
  const involves = (subjectId: string) => {
    const expense = snapshot.expenses.find(item => item.id === subjectId);
    if (expense) return expense.payerId === me.id || expense.shares.some(share => share.memberId === me.id);
    const payment = snapshot.payments.find(item => item.id === subjectId);
    return Boolean(payment && (payment.fromId === me.id || payment.toId === me.id));
  };
  const unread = [
    ...new Map(
      snapshot.comments
        .filter(comment => comment.authorId !== me.id && comment.at > seenAt(comment.subjectId) && involves(comment.subjectId))
        .map(comment => [comment.subjectId, comment]),
    ).values(),
  ];
  if (toConfirm.length + disputed.length + rejected.length + restore.length + unread.length === 0) return null;

  async function decide(id: string, accept: boolean) {
    setBusy(id);
    setError(null);
    try {
      if (accept) {
        const saved = await api.confirmPayment(id);
        apply(current => ({ ...current, payments: current.payments.map(item => (item.id === id ? saved : item)) }));
      } else {
        const saved = await api.rejectPayment(id);
        apply(current => ({ ...current, payments: current.payments.map(item => (item.id === id ? saved : item)) }));
      }
    } catch (cause) {
      setError(errorMessage(cause));
    }
    setBusy(null);
  }

  return (
    <section className="sec inbox">
      <SectionHead title="Czeka na ciebie">
        <span className="badge">{toConfirm.length + disputed.length + rejected.length + restore.length + unread.length}</span>
      </SectionHead>
      <ul className="list">
        {toConfirm.map(payment => {
          const from = memberById.get(payment.fromId);
          return (
            <li key={payment.id} className="list-row inbox-row">
              <button type="button" className="inbox-open" onClick={() => openPayment(payment)}>
                <Avatar member={from} size={36} />
                <span className="inbox-text">
                  {from?.name} mówi, że oddał(a)
                  <strong className="num">{formatMoney(payment.amountCents)}</strong>
                  {payment.proofKey && <span className="inbox-proof">z potwierdzeniem przelewu</span>}
                </span>
              </button>
              <span className="inbox-actions">
                <button type="button" className="btn small" disabled={busy === payment.id} onClick={() => decide(payment.id, false)}>
                  Nie dotarło
                </button>
                <button type="button" className="btn small primary" disabled={busy === payment.id} onClick={() => decide(payment.id, true)}>
                  Potwierdzam
                </button>
              </span>
            </li>
          );
        })}
        {rejected.map(payment => (
          <li key={payment.id} className="list-row inbox-row">
            <button type="button" className="inbox-open" onClick={() => openPayment(payment)}>
              <span className="inbox-flag neg">
                <Icon name="hand" />
              </span>
              <span className="inbox-text">
                {memberById.get(payment.toId)?.name}: „nie dotarło”
                <strong className="num">{formatMoney(payment.amountCents)}</strong>
                <span className="inbox-proof inbox-warn">wyjaśnij i wyślij ponownie</span>
              </span>
            </button>
          </li>
        ))}
        {restore.map(expense => (
          <li key={expense.id} className="list-row inbox-row">
            <button type="button" className="inbox-open" onClick={() => editExpense(expense)}>
              <span className="inbox-flag">
                <Icon name="undo" />
              </span>
              <span className="inbox-text">
                {memberById.get(expense.payerId)?.name} prosi o przywrócenie „{expense.title}”
                <strong className="num">{formatMoney(expense.amountCents)}</strong>
              </span>
            </button>
          </li>
        ))}
        {unread.map(comment => {
          const expense = snapshot.expenses.find(item => item.id === comment.subjectId);
          const payment = snapshot.payments.find(item => item.id === comment.subjectId);
          return (
            <li key={`c-${comment.subjectId}`} className="list-row inbox-row">
              <button type="button" className="inbox-open" onClick={() => (expense ? editExpense(expense) : payment && openPayment(payment))}>
                <Avatar member={memberById.get(comment.authorId)} size={36} />
                <span className="inbox-text">
                  {memberById.get(comment.authorId)?.name} pisze pod „{expense ? expense.title : "spłatą"}”
                  <span className="inbox-quote">„{comment.text}”</span>
                </span>
              </button>
            </li>
          );
        })}
        {disputed.map(expense => (
          <li key={expense.id} className="list-row inbox-row">
            <button type="button" className="inbox-open" onClick={() => editExpense(expense)}>
              <span className="inbox-flag warn">
                <Icon name="alert" />
              </span>
              <span className="inbox-text">
                {expense.disputes.map(dispute => memberById.get(dispute.memberId)?.name).join(", ")} kwestionuje „{expense.title}”
                <strong className="num">{formatMoney(expense.amountCents)}</strong>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function TransferRow({ transfer }: { transfer: Transfer }) {
  const { me, memberById, snapshot } = useStore();
  const { settle } = useContext(EditContext);
  const from = memberById.get(transfer.fromId);
  const to = memberById.get(transfer.toId);
  const iPay = me?.id === transfer.fromId;
  const iGet = me?.id === transfer.toId;
  const waiting = snapshot.payments.find(
    payment => payment.status === "pending" && payment.fromId === transfer.fromId && payment.toId === transfer.toId && (payment.basketId ?? null) === transfer.basketId,
  );
  return (
    <li className={`list-row${iPay || iGet ? " mine" : ""}`}>
      <span className="pair">
        <Avatar member={from} size={30} />
        <Icon name="arrow" />
        <Avatar member={to} size={30} />
      </span>
      <span className="who">
        <b>
          {iPay ? "Ty" : from?.name} → {iGet ? "ty" : to?.name}
        </b>
        <Amount cents={transfer.amountCents} className={iPay || iGet ? "mine-amount" : "muted"} />
      </span>
      {waiting ? (
        <span className="tag warn">{iGet ? "potwierdź" : "czeka"}</span>
      ) : (
        (iPay || iGet) && (
          <button type="button" className={iPay ? "btn small primary" : "btn small"} onClick={() => settle(transfer)}>
            {iPay ? "Oddaję" : "Odebrane"}
          </button>
        )
      )}
    </li>
  );
}
