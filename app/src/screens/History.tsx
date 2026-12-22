import { createContext, useContext, useState } from "react";
import { Icon } from "../design/Icon";
import type { Transfer } from "../ledger";
import { categoryOf, type Basket, type Expense, type Payment } from "../model";
import { formatMoney } from "../money";
import { useStore } from "../store";
import { LogList } from "../trust";
import type { GroupSummary } from "../groups";
import { Avatar, dayLabel, monthLabel, Segment, SectionHead } from "../ui";
import { GroupHeader } from "./GroupHeader";

type Item = { kind: "expense"; value: Expense } | { kind: "payment"; value: Payment };

export const EditContext = createContext<{
  editExpense: (expense: Expense) => void;
  newExpense: (basketId: string | null) => void;
  openPayment: (payment: Payment) => void;
  editBasket: (basket: Basket | null) => void;
  settle: (transfer: Transfer) => void;
}>({
  settle: () => {},
  editExpense: () => {},
  newExpense: () => {},
  openPayment: () => {},
  editBasket: () => {},
});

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

export function ActivityList({ limit, memberId }: { limit?: number; memberId?: string }) {
  const items = useItems(memberId).slice(0, limit);
  if (items.length === 0)
    return (
      <div className="list">
        <p className="list-empty">Jeszcze nic tu nie ma.</p>
      </div>
    );
  return (
    <ul className="list expenses">
      {items.map(item => (
        <ActivityRow key={item.value.id} item={item} />
      ))}
    </ul>
  );
}

export function ActivityRow({ item }: { item: Item }) {
  const { me, memberById, snapshot, groupId } = useStore();
  const talk = snapshot.comments.filter(comment => comment.subjectId === item.value.id).length;
  const group = item.value.basketId && !groupId ? snapshot.baskets.find(basket => basket.id === item.value.basketId)?.name : null;
  const { editExpense, openPayment } = useContext(EditContext);
  const nameOf = (id: string) => (id === me?.id ? "Ty" : memberById.get(id)?.name ?? "ktoś");

  if (item.kind === "payment") {
    const payment = item.value;
    return (
      <li>
        <button type="button" className="list-row expense" onClick={() => openPayment(payment)}>
          <span className="cat cat-pay">
            <Icon name="undo" />
          </span>
          <span className="ex-body">
            <b>
              {nameOf(payment.fromId)} → {nameOf(payment.toId)}
            </b>
            <small>
              spłata · {dayLabel(payment.date)}
              {group && ` · ${group}`}
            </small>
            {(payment.status !== "confirmed" || talk > 0) && (
              <span className="ex-tags">
                {payment.status === "pending" && <span className="tag warn">czeka na potwierdzenie</span>}
                {payment.status === "rejected" && <span className="tag neg">nie dotarło</span>}
                {talk > 0 && (
                  <span className="tag">
                    <Icon name="comment" /> {talk}
                  </span>
                )}
              </span>
            )}
          </span>
          <span className="ex-amt">
            <b className={`num${payment.status === "rejected" ? " struck" : payment.status === "pending" ? " muted" : " pos"}`}>{formatMoney(payment.amountCents)}</b>
          </span>
        </button>
      </li>
    );
  }

  const expense = item.value;
  const myShare = me ? expense.shares.find(share => share.memberId === me.id)?.amountCents ?? 0 : 0;
  const category = categoryOf(expense.category);
  const disputed = expense.disputes.length > 0;
  return (
    <li>
      <button type="button" className="list-row expense" onClick={() => editExpense(expense)}>
        <span className="cat">
          <Icon name={category.icon} />
        </span>
        <span className="ex-body">
          <b>{expense.title}</b>
          <small>
            {expense.payerId === me?.id ? "Ty płacisz" : `płaci ${nameOf(expense.payerId)}`} · {expense.shares.length} os. · {dayLabel(expense.date)}
            {group && ` · ${group}`}
          </small>
          {(disputed || !expense.receiptKey || talk > 0) && (
            <span className="ex-tags">
              {disputed && <span className="tag neg">zakwestionowany</span>}
              {!expense.receiptKey && <span className="tag">bez dowodu</span>}
              {talk > 0 && (
                <span className="tag">
                  <Icon name="comment" /> {talk}
                </span>
              )}
            </span>
          )}
        </span>
        <span className="ex-amt">
          <b className={`num${disputed ? " struck" : ""}`}>{formatMoney(expense.amountCents)}</b>
          {myShare > 0 && expense.payerId !== me?.id && <small className="num">twoje {formatMoney(myShare)}</small>}
        </span>
      </button>
    </li>
  );
}

export function History({ groups }: { groups: GroupSummary[] }) {
  const { snapshot, memberById, me } = useStore();
  const [filter, setFilter] = useState<string>("");
  const [mode, setMode] = useState<"items" | "log">("items");
  const items = useItems(filter || undefined);
  const months = new Map<string, Item[]>();
  for (const item of items) {
    const key = item.value.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), item]);
  }
  const total = snapshot.expenses.reduce((sum, expense) => sum + expense.amountCents, 0);

  return (
    <div className="page">
      <GroupHeader
        view="history"
        groups={groups}
        meta={
          <>
            Razem <span className="num">{formatMoney(total)}</span> w {snapshot.expenses.length} wydatkach
          </>
        }
      />
      <Segment
        className="history-seg"
        label="Widok historii"
        value={mode}
        onChange={setMode}
        options={[
          ["items", "Wydatki i spłaty"],
          ["log", "Dziennik zmian"],
        ]}
      />
      {mode === "log" ? (
        <section className="sec">
          <p className="sec-lede">Każda zmiana zostaje tu na zawsze: kto, co i kiedy. Nikt nie może tego wyczyścić.</p>
          <LogList />
        </section>
      ) : (
        <>
          <div className="chips history-people" role="radiogroup" aria-label="Pokaż">
            <button type="button" role="radio" aria-checked={!filter} className={!filter ? "chip on" : "chip"} onClick={() => setFilter("")}>
              Wszyscy
            </button>
            {snapshot.members.map(member => (
              <button type="button" key={member.id} role="radio" aria-checked={filter === member.id} className={filter === member.id ? "chip on" : "chip"} onClick={() => setFilter(member.id)}>
                <Avatar member={memberById.get(member.id)} size={22} />
                {member.id === me?.id ? "Ty" : member.name}
              </button>
            ))}
          </div>
          {items.length === 0 && (
            <div className="list sec">
              <p className="list-empty">Jeszcze nic tu nie ma.</p>
            </div>
          )}
          {[...months].map(([month, monthItems]) => (
            <section key={month} className="sec">
              <SectionHead title={monthLabel(`${month}-01`)}>
                <span className="sec-meta num">{formatMoney(monthItems.reduce((sum, item) => sum + (item.kind === "expense" ? item.value.amountCents : 0), 0))}</span>
              </SectionHead>
              <ul className="list expenses">
                {monthItems.map(item => (
                  <ActivityRow key={item.value.id} item={item} />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
