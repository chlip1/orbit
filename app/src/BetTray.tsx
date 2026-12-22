import type { CSSProperties, ReactNode } from "react";
import { CHIPS, shortAmount, tokensFor } from "./bets";
import { formatChips } from "./chips";
import { Icon } from "./design/Icon";

export function BetTray({
  left,
  stake,
  chip,
  onChip,
  canUndo,
  onUndo,
  onClear,
  locked = false,
}: {
  left: number | null;
  stake: number;
  chip: number;
  onChip: (value: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  onClear: () => void;
  locked?: boolean;
}) {
  return (
    <div className="bet-tray" role="group" aria-label="Twoje żetony">
      <div className="bet-tray-top">
        <span className="bet-stat">
          <small>Saldo</small>
          <b className="num">{left === null ? "…" : formatChips(left)}</b>
        </span>
        <span className="bet-stat bet-stat-stake">
          <small>Stawka</small>
          <b className="num" aria-live="polite">
            {formatChips(stake)}
          </b>
        </span>
        <button type="button" className="bet-tool" onClick={onUndo} disabled={locked || !canUndo}>
          <Icon name="undo" />
          Cofnij
        </button>
        <button type="button" className="bet-tool" onClick={onClear} disabled={locked || stake === 0}>
          <Icon name="trash" />
          Wyczyść
        </button>
      </div>
      <div className="chip-picker" role="radiogroup" aria-label="Wartość żetonu">
        {CHIPS.map(value => (
          <button
            type="button"
            key={value}
            role="radio"
            aria-checked={chip === value}
            className={`token token-${value}${chip === value ? " token-on" : ""}${left !== null && value > left ? " token-over" : ""}`}
            onClick={() => onChip(value)}
          >
            <span>{value}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function StakeChips({ amount }: { amount: number }) {
  return (
    <span className="stake-chips" aria-hidden="true">
      {tokensFor(amount).map((value, index) => (
        <span key={index} className={`token token-small token-${value}`} style={{ "--i": index } as CSSProperties} />
      ))}
      <span className="chip-amount">{shortAmount(amount)}</span>
    </span>
  );
}

export function BetSpot({
  stake,
  chip,
  onPlace,
  locked = false,
  lockedText,
}: {
  stake: number;
  chip: number;
  onPlace: () => void;
  locked?: boolean;
  lockedText?: string;
}) {
  return (
    <button type="button" className="bet-spot" onClick={onPlace} disabled={locked}>
      <span className="bet-spot-ring">{stake > 0 ? <StakeChips amount={stake} /> : <Icon name="plus" />}</span>
      <span className="bet-spot-text">
        <strong>{locked && lockedText ? lockedText : `${stake > 0 ? "Dołóż" : "Postaw"} ${chip}`}</strong>
        {!locked && <small>Stuknij pole, żeby położyć żeton</small>}
      </span>
    </button>
  );
}

export function MyBets({
  total,
  items,
  onRemove,
  locked = false,
}: {
  total: number;
  items: { key: string; label: string; odds: string; amount: number }[];
  onRemove: (key: string) => void;
  locked?: boolean;
}) {
  return (
    <div className="my-bets">
      <div className="my-bets-head">
        <h3>Twoje zakłady</h3>
        <strong>{formatChips(total)}</strong>
      </div>
      <ul className="bet-list">
        {items.map(item => (
          <li key={item.key}>
            <span>{item.label}</span>
            <small>{item.odds}</small>
            <strong>{item.amount}</strong>
            <button
              type="button"
              className="bet-remove"
              aria-label={`Usuń zakład ${item.label}`}
              onClick={() => onRemove(item.key)}
              disabled={locked}
            >
              <Icon name="x" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReadyButton({
  ready,
  dirty,
  disabled = false,
  onClick,
  children = "Gotowy",
}: {
  ready: boolean;
  dirty: boolean;
  disabled?: boolean;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={ready && !dirty ? "spin-button spin-button-ready" : "spin-button"}
      onClick={onClick}
      disabled={dirty || disabled}
      aria-pressed={ready}
    >
      {dirty ? (
        "Kładę na stół…"
      ) : ready ? (
        <>
          <Icon name="check" />
          Gotowy
          <small>stuknij, żeby cofnąć</small>
        </>
      ) : (
        children
      )}
    </button>
  );
}
