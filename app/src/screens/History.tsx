import { useContext, useState } from "react";
import { Icon } from "../design/Icon";
import { CREW_NAME } from "../groups";
import type { Expense, Payment } from "../model";
import { formatMoney, formatMoneyShort } from "../money";
import { useStore } from "../store";
import { LogList } from "../trust";
import { Amount, Avatar, BackLink, monthLabel } from "../ui";
import { EditContext } from "./EditContext";

type Item = { kind: "expense"; value: Expense } | { kind: "payment"; value: Payment };

const PAGE = 40;

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pl-PL", { weekday: "short" });

function useItems(memberId?: string): Item[] {
  const { snapshot } = useStore();
  const items: Item[] = [
    ...snapshot.expenses.map(value => ({ kind: "expense" as const, value })),
    ...snapshot.payments.map(value => ({ kind: "payment" as const, value })),
  ];
  return items
    .filter(item => {
      if (!memberId) return true;
      if (item.kind === "payment") return item.value.fromId === memberId || item.value.toId === memberId;
      return item.value.payerId === memberId || item.value.shares.some(share => share.memberId === memberId);
    })
    .sort((a, b) => b.value.date.localeCompare(a.value.date) || b.value.createdAt.localeCompare(a.value.createdAt));
}

const spent = (items: Item[]) => items.reduce((sum, item) => sum + (item.kind === "expense" && item.value.disputes.length === 0 ? item.value.amountCents : 0), 0);

/** Expenses and payments month by month; the day stands once, next to its first entry. */
export function ActivityList({ memberId }: { memberId?: string }) {
  const all = useItems(memberId);
  const [shown, setShown] = useState(PAGE);
  if (all.length === 0)
    return (
      <div className="list">
        <p className="list-empty">Jeszcze nic tu nie ma.</p>
      </div>
    );
  const visible = all.slice(0, shown);
  const months = [...new Set(visible.map(item => item.value.date.slice(0, 7)))];
  return (
    <>
      {months.map(month => {
        const items = visible.filter(item => item.value.date.startsWith(month));
        return (
          <section key={month} className="month-group">
            <div className="sec-head">
              <h2>{monthLabel(`${month}-01`)}</h2>
              <span className="sec-meta num">{formatMoney(spent(all.filter(item => item.value.date.startsWith(month))))}</span>
            </div>
            <ul className="list activity">
              {items.map((item, index) => (
                <ActivityRow key={item.value.id} item={item} first={items[index - 1]?.value.date !== item.value.date} />
              ))}
            </ul>
          </section>
        );
      })}
      {all.length > shown && (
        <button type="button" className="btn wide more-activity" onClick={() => setShown(count => count + PAGE)}>
          Pokaż starsze
        </button>
      )}
    </>
  );
}

function DayMark({ date, first }: { date: string; first: boolean }) {
  return (
    <time className={`day-mark${first ? "" : " again"}`} dateTime={date}>
      <b>{Number(date.slice(8))}</b>
      <small>{weekday(date)}</small>
    </time>
  );
}

function Talk({ count }: { count: number }) {
  return (
    <span className="tag" aria-label={`Komentarze: ${count}`}>
      <Icon name="comment" /> {count}
    </span>
  );
}

function ActivityRow({ item, first }: { item: Item; first: boolean }) {
  const { me, memberById, snapshot } = useStore();
  const { editExpense, openPayment } = useContext(EditContext);
  const talk = snapshot.comments.filter(comment => comment.subjectId === item.value.id).length;
  const nameOf = (id: string) => (id === me?.id ? "Ty" : memberById.get(id)?.name ?? "ktoś");

  if (item.kind === "payment") {
    const payment = item.value;
    return (
      <li className={first ? "new-day" : undefined}>
        <button type="button" className="entry" onClick={() => openPayment(payment)}>
          <DayMark date={payment.date} first={first} />
          <span className="entry-main">
            <b>
              {nameOf(payment.fromId)} <Icon name="arrow" /> {nameOf(payment.toId)}
            </b>
            <small>spłata długu</small>
            {(payment.status !== "confirmed" || talk > 0) && (
              <span className="entry-tags">
                {payment.status === "pending" && <span className="tag warn">czeka na potwierdzenie</span>}
                {payment.status === "rejected" && <span className="tag neg">nie dotarło</span>}
                {talk > 0 && <Talk count={talk} />}
              </span>
            )}
          </span>
          <span className="entry-side">
            <span className={`num${payment.status === "rejected" ? " struck" : " muted"}`}>{formatMoney(payment.amountCents)}</span>
          </span>
        </button>
      </li>
    );
  }

  const expense = item.value;
  const mine = expense.payerId === me?.id;
  const share = expense.shares.find(entry => entry.memberId === me?.id)?.amountCents ?? 0;
  const effect = mine ? expense.amountCents - share : -share;
  const disputed = expense.disputes.length > 0;
  return (
    <li className={first ? "new-day" : undefined}>
      <button type="button" className="entry" onClick={() => editExpense(expense)}>
        <DayMark date={expense.date} first={first} />
        <span className="entry-main">
          <b>{expense.title}</b>
          <small className="entry-payer">
            <Avatar member={memberById.get(expense.payerId)} size={18} />
            <span>
              {mine ? "Ty płacisz" : `${nameOf(expense.payerId)} płaci`} <span className="num">{formatMoneyShort(expense.amountCents)}</span>
            </span>
          </small>
          {(disputed || !expense.receiptKey || talk > 0) && (
            <span className="entry-tags">
              {disputed && <span className="tag neg">zakwestionowany</span>}
              {!expense.receiptKey && <span className="tag">bez paragonu</span>}
              {talk > 0 && <Talk count={talk} />}
            </span>
          )}
        </span>
        <span className="entry-side">
          {effect === 0 ? (
            <small>{mine ? "tylko twoje" : "bez ciebie"}</small>
          ) : (
            <>
              {disputed ? <span className="num struck">{formatMoney(effect)}</span> : <Amount cents={effect} sign />}
              <small>{disputed ? "nie liczy się" : mine ? "za innych" : "twoja część"}</small>
            </>
          )}
        </span>
      </button>
    </li>
  );
}

/** The change log of the group; the expenses themselves live on the group screen. */
export function History() {
  const { group, groupId } = useStore();
  return (
    <div className="page">
      <BackLink href={`#/g/${groupId}`} label={group?.name ?? CREW_NAME} />
      <header className="page-head">
        <h1>Dziennik zmian</h1>
        <p className="lead">Kto, co i kiedy. Wpisów nie da się zmienić ani usunąć.</p>
      </header>
      <section className="sec">
        <LogList />
      </section>
    </div>
  );
}
