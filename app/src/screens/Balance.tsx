import { useContext, useState, type ReactNode } from "react";
import { Icon } from "../design/Icon";
import { openMoves, type GroupSummary } from "../groups";
import type { Transfer } from "../ledger";
import type { Payment } from "../model";
import { formatMoney } from "../money";
import { useStore } from "../store";
import { Amount, Avatar, daysWord, MoneyParts, Sheet } from "../ui";
import { EditContext } from "./EditContext";

const verb = (cents: number) => (cents < 0 ? "Wisisz" : cents > 0 ? "Należy ci się" : "Jesteś na zero");

const MOONS = [215, 325, 40, 145];
const TILT = (-18 * Math.PI) / 180;

function moonAt(degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const [x, y] = [Math.cos(angle) * 58, Math.sin(angle) * 31];
  return { left: 70 + x * Math.cos(TILT) - y * Math.sin(TILT), top: 48 + x * Math.sin(TILT) + y * Math.cos(TILT) };
}

/** Me as the planet, the people I have something to settle with as moons on my ring. */
function DebtOrbit({ meId, ids }: { meId: string; ids: string[] }) {
  const { memberById } = useStore();
  return (
    <span className="debt-orbit" aria-hidden="true">
      <svg viewBox="0 0 140 96">
        <ellipse cx="70" cy="48" rx="58" ry="31" transform="rotate(-18 70 48)" />
      </svg>
      <span className="debt-planet">
        <Avatar member={memberById.get(meId)} size={44} />
      </span>
      {ids.slice(0, MOONS.length).map((id, index) => (
        <span key={id} className="debt-moon" style={moonAt(MOONS[index]!)}>
          <Avatar member={memberById.get(id)} size={26} />
        </span>
      ))}
    </span>
  );
}

function DebtRow({ transfer, meId, payment, onPick }: { transfer: Transfer; meId: string; payment: Payment | undefined; onPick: () => void }) {
  const { memberById } = useStore();
  const iPay = transfer.fromId === meId;
  const other = memberById.get(iPay ? transfer.toId : transfer.fromId);
  const state = payment ? (iPay ? "czeka na potwierdzenie" : "potwierdź odbiór") : iPay ? "ty wisisz" : "wisi tobie";
  return (
    <li>
      <button type="button" className="debt" onClick={onPick} data-debt={`${transfer.fromId}>${transfer.toId}`}>
        <Avatar member={other} size={36} />
        <span className="debt-who">
          <b>{other?.name ?? "ktoś"}</b>
          <small className={payment ? "warn" : undefined}>{state}</small>
        </span>
        <Amount cents={iPay ? -transfer.amountCents : transfer.amountCents} sign />
        <Icon name="right" />
      </button>
    </li>
  );
}

/** Who owes whom, seen from my side, with the one button that settles it. Used on top of a group and on the crew tab. */
export function BalanceCard({ group, meId, head, children, since = 0, labelledBy }: { group: GroupSummary; meId: string; head?: ReactNode; children?: ReactNode; since?: number; labelledBy?: string }) {
  const { full } = useStore();
  const { settle, openPayment } = useContext(EditContext);
  const [choosing, setChoosing] = useState(false);
  const balance = group.standingCents;
  const open = openMoves(group);
  const waiting = (transfer: Transfer) =>
    full.payments.find(payment => payment.status === "pending" && (payment.basketId ?? null) === transfer.basketId && payment.fromId === transfer.fromId && payment.toId === transfer.toId);
  const other = (transfer: Transfer) => (transfer.fromId === meId ? transfer.toId : transfer.fromId);
  const rows = (transfers: Transfer[]) =>
    transfers.map(transfer => {
      const payment = waiting(transfer);
      return (
        <DebtRow
          key={`${transfer.fromId}-${transfer.toId}`}
          transfer={transfer}
          meId={meId}
          payment={payment}
          onPick={() => {
            setChoosing(false);
            if (payment) openPayment(payment);
            else settle(transfer);
          }}
        />
      );
    });
  return (
    <section className={`balance tone-${balance < 0 ? "neg" : balance > 0 ? "pos" : "zero"}`} aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : "Rozliczenie"}>
      {head}
      <div className="balance-top">
        <div>
          <p className="balance-verb">
            {verb(balance)}
            {balance < 0 && since > 0 && ` od ${since === 1 ? "wczoraj" : daysWord(since)}`}
          </p>
          <p className="balance-amount num">
            <MoneyParts cents={balance} />
          </p>
        </div>
        <DebtOrbit meId={meId} ids={group.mine.length > 0 ? group.mine.map(other) : group.memberIds.filter(id => id !== meId)} />
      </div>
      {group.mine.length > 0 ? <ul className="debts">{rows(group.mine)}</ul> : <p className="balance-quiet">Nikomu nic nie wisisz i nikt nie wisi tobie.</p>}
      {open.length > 0 && (
        <button type="button" className="btn primary wide settle-up" onClick={() => (open.length === 1 ? settle(open[0]!) : setChoosing(true))}>
          Rozlicz się
        </button>
      )}
      {children}
      {choosing && (
        <Sheet onClose={() => setChoosing(false)} title="Z kim się rozliczasz?" closeLabel="Anuluj">
          <ul className="debts debts-pick">{rows(open)}</ul>
        </Sheet>
      )}
    </section>
  );
}

/** Debts between the other members: visible, but out of the way of mine. */
export function OtherDebts({ transfers, open }: { transfers: Transfer[]; open: boolean }) {
  const { memberById } = useStore();
  const name = (id: string) => memberById.get(id)?.name ?? "ktoś";
  if (transfers.length === 0) return null;
  return (
    <details className="debts-rest" open={open}>
      <summary>
        <span>Między innymi osobami</span>
        <span className="debts-count num">{transfers.length}</span>
        <Icon name="down" />
      </summary>
      <ul>
        {transfers.map(transfer => (
          <li key={`${transfer.fromId}-${transfer.toId}`}>
            <Avatar member={memberById.get(transfer.fromId)} size={26} />
            <span>
              {name(transfer.fromId)} <Icon name="arrow" /> {name(transfer.toId)}
            </span>
            <b className="num">{formatMoney(transfer.amountCents)}</b>
          </li>
        ))}
      </ul>
    </details>
  );
}
