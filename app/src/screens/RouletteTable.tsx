import type { CSSProperties } from "react";
import type { Member } from "../model";
import { initials, inkFor } from "../ui";
import { colorOf } from "./RouletteWheel";
import {
  betKey,
  chipPosition,
  covers,
  describeBet,
  oddsOf,
  ROW_H,
  ZERO_H,
  zonesFor,
  type BetMode,
  type TableBet,
  type Zone,
} from "./rouletteBets";

export type PlacedBet = { memberId: string; bet: TableBet; amount: number; draft?: boolean; fresh?: boolean };

const shortAmount = (amount: number) =>
  amount >= 1000 ? `${(amount / 1000).toFixed(amount % 1000 === 0 ? 0 : 1)}k` : `${amount}`;

const pct = (value: number) => `${value * 100}%`;

function Stack({ bets, memberById, style }: { bets: PlacedBet[]; memberById: Map<string, Member>; style?: CSSProperties }) {
  const total = bets.reduce((sum, item) => sum + item.amount, 0);
  const shown = bets.slice(0, 3);
  return (
    <span className="chip-stack" style={style}>
      {shown.map((item, index) => {
        const member = memberById.get(item.memberId);
        return (
          <span
            key={`${item.memberId}-${index}`}
            className={`table-chip${item.draft ? " table-chip-draft" : ""}${item.fresh ? " table-chip-fresh" : ""}`}
            style={{ "--c": inkFor(item.memberId), "--o": `${(index - (shown.length - 1) / 2) * 9}px`, zIndex: index + 1 } as CSSProperties}
            title={`${member?.name}: ${item.amount}`}
          >
            {member?.photoKey ? <img src={`/${member.photoKey}`} alt="" /> : <span>{initials(member?.name ?? "?")}</span>}
          </span>
        );
      })}
      <span className="chip-amount">{shortAmount(total)}</span>
    </span>
  );
}

function group(bets: PlacedBet[], keyOf: (bet: PlacedBet) => string | null) {
  const map = new Map<string, PlacedBet[]>();
  for (const bet of bets) {
    const key = keyOf(bet);
    if (key === null) continue;
    map.set(key, [...(map.get(key) ?? []), bet]);
  }
  return map;
}

function ZoneButton({ zone, on, onPick }: { zone: Zone; on: boolean; onPick: (bet: TableBet) => void }) {
  const { x0, x1, y0, y1 } = zone.box;
  return (
    <button
      type="button"
      className={`rt-zone${zone.diamond ? " rt-zone-diamond" : ""}${on ? " rt-zone-on" : ""}`}
      style={{ left: pct(x0), width: pct(x1 - x0), top: `${y0}px`, height: `${y1 - y0}px` }}
      data-zone={zone.id}
      aria-label={`${describeBet(zone.bet)}, wypłata ${oddsOf(zone.bet)}`}
      aria-pressed={on}
      onClick={() => onPick(zone.bet)}
    >
      <span className="rt-dot" style={{ left: pct((zone.x - x0) / (x1 - x0)), top: `${zone.y - y0}px` }} />
    </button>
  );
}

const EVEN_MONEY: [string, TableBet][] = [
  ["1–18", { type: "low" }],
  ["Parzyste", { type: "even" }],
  ["Czerwone", { type: "red" }],
  ["19–36", { type: "high" }],
  ["Nieparzyste", { type: "odd" }],
  ["Czarne", { type: "black" }],
];

export function RouletteTable({
  placed,
  memberById,
  mode,
  selected,
  chip,
  onPick,
}: {
  placed: PlacedBet[];
  memberById: Map<string, Member>;
  mode: BetMode;
  selected: TableBet | null;
  chip: number;
  onPick: (bet: TableBet) => void;
}) {
  const inside = group(placed, item => {
    const position = chipPosition(item.bet);
    return position ? `${position.x.toFixed(4)}|${position.y}` : null;
  });
  const outside = group(placed, item => (chipPosition(item.bet) ? null : betKey(item.bet)));
  const selectedKey = selected ? betKey(selected) : null;
  const ghostAt = selected ? chipPosition(selected) : null;
  const zoned = mode !== "single";
  const isOn = (bet: TableBet) => betKey(bet) === selectedKey;
  const covered = (n: number) => (selected ? covers(selected, n) : false);

  const outsideField = (bet: TableBet, label: string, className = "") => {
    const bets = outside.get(betKey(bet));
    const on = isOn(bet);
    return (
      <button
        type="button"
        key={betKey(bet)}
        className={`rt-out${className}${on ? " rt-out-on" : ""}`}
        onClick={() => onPick(bet)}
        aria-label={`${describeBet(bet)}, wypłata ${oddsOf(bet)}`}
        aria-pressed={on}
      >
        {bet.type === "red" || bet.type === "black" ? (
          <span className={`rt-diamond rt-diamond-${bet.type}`} />
        ) : (
          <span className="rt-out-label">{label}</span>
        )}
        {bets ? <Stack bets={bets} memberById={memberById} /> : on ? <span className="rt-ghost">+{shortAmount(chip)}</span> : null}
      </button>
    );
  };

  return (
    <div className={`rt rt-mode-${mode}`}>
      <div className="rt-inside">
        <div className={`rt-grid${zoned ? " rt-zoned" : ""}`} style={{ gridTemplateRows: `${ZERO_H}px repeat(12, ${ROW_H}px)` }}>
          <button
            type="button"
            className={`rt-zero${covered(0) ? " rt-covered" : ""}`}
            onClick={() => onPick({ type: "straight", value: 0 })}
            tabIndex={zoned ? -1 : undefined}
            aria-label="Liczba 0, wypłata 35:1"
            aria-pressed={isOn({ type: "straight", value: 0 })}
          >
            <span className="rt-number rt-zero-number">0</span>
          </button>
          {Array.from({ length: 36 }, (_, index) => index + 1).map(n => (
            <button
              type="button"
              key={n}
              className={`rt-cell${covered(n) ? " rt-covered" : ""}`}
              onClick={() => onPick({ type: "straight", value: n })}
              tabIndex={zoned ? -1 : undefined}
              aria-label={`Liczba ${n}, wypłata 35:1`}
              aria-pressed={isOn({ type: "straight", value: n })}
            >
              <span className={`rt-number rt-${colorOf(n)}`}>{n}</span>
            </button>
          ))}
        </div>
        {zoned && (
          <div className="rt-zones">
            {zonesFor(mode).map(zone => (
              <ZoneButton key={zone.id} zone={zone} on={isOn(zone.bet)} onPick={onPick} />
            ))}
          </div>
        )}
        <div className="rt-chips" aria-hidden="true">
          {[...inside.entries()].map(([key, bets]) => {
            const [x, y] = key.split("|").map(Number) as [number, number];
            return <Stack key={key} bets={bets} memberById={memberById} style={{ left: pct(x), top: `${y}px` }} />;
          })}
          {ghostAt && !inside.has(`${ghostAt.x.toFixed(4)}|${ghostAt.y}`) && (
            <span className="rt-ghost rt-ghost-inside" style={{ left: pct(ghostAt.x), top: `${ghostAt.y}px` }}>
              +{shortAmount(chip)}
            </span>
          )}
        </div>
      </div>

      <div className="rt-outside">
        {[1, 2, 3].map(value => outsideField({ type: "column", value }, "2:1", " rt-col"))}
        {[1, 2, 3].map(value => outsideField({ type: "dozen", value }, `${value * 12 - 11}–${value * 12}`))}
        {EVEN_MONEY.map(([label, bet]) => outsideField(bet, label))}
      </div>
    </div>
  );
}
