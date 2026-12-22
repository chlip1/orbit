import { useContext, useEffect, useState } from "react";
import { api, errorMessage } from "../api";
import { Icon } from "../design/Icon";
import type { GroupSummary } from "../groups";
import { counted } from "../ledger";
import { formatMoney } from "../money";
import { useStore } from "../store";
import { seenAt } from "../trust";
import { Avatar, daysWord, Empty, peopleWord, Row, SectionHead } from "../ui";
import { BalanceCard, OtherDebts } from "./Balance";
import { EditContext } from "./EditContext";
import { GroupHeader } from "./GroupHeader";
import { ActivityList } from "./History";

/** The group's expenses on one screen: who owes whom with the button to settle, then everything that was paid. */
export function GroupScreen({ groups, onAdd }: { groups: GroupSummary[]; onAdd: () => void }) {
  const { me, transfers, snapshot, group, groupId, admin, stats } = useStore();
  const { editBasket } = useContext(EditContext);
  const [trip, setTrip] = useState<{ title: string; from: string } | null>(null);
  useEffect(() => {
    if (!group) return;
    api.trip(group.id).then(setTrip).catch(() => setTrip(null));
  }, [group]);

  const base = `#/g/${groupId}`;
  const summary = groups.find(item => item.id === groupId);
  const empty = snapshot.expenses.length === 0 && snapshot.payments.length === 0;
  const total = counted(snapshot).expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
  if (!me) return null;
  const others = transfers.filter(transfer => transfer.fromId !== me.id && transfer.toId !== me.id);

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
                , wydane razem <span className="num">{formatMoney(total)}</span>
              </>
            )}
          </>
        }
      />

      {empty ? (
        <Empty
          title="Nikt jeszcze nic nie zapłacił"
          actions={
            <button type="button" className="btn primary" onClick={onAdd}>
              <Icon name="plus" /> Dodaj pierwszy wydatek
            </button>
          }
        >
          Kto zapłacił, wpisuje kwotę i zaznacza, kto się składa. Tu zobaczysz, kto komu ile wisi.
        </Empty>
      ) : (
        <div className="cols">
          <div>
            {summary && (
              <BalanceCard group={summary} meId={me.id} since={stats.get(me.id)?.daysInDebt ?? 0}>
                <OtherDebts transfers={others} open={summary.mine.length === 0} />
              </BalanceCard>
            )}
            <Inbox />
          </div>
          <div>
            <ActivityList />
          </div>
        </div>
      )}

      <section className="sec">
        <SectionHead title="Grupa" />
        <div className="rows">
          {trip && <Row icon="mountain" label="Plan wyjazdu" hint={trip.title} href={`${base}/plan`} end={<span className="num">{daysWord(Math.max(0, Math.ceil((Date.parse(`${trip.from}T12:00:00`) - Date.now()) / 86_400_000)))}</span>} />}
          <Row icon="history" label="Dziennik zmian" hint="kto, co i kiedy" href={`${base}/historia`} />
          {admin && group && <Row icon="edit" label="Edytuj grupę" hint="nazwa i skład" onClick={() => editBasket(group)} />}
        </div>
      </section>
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
