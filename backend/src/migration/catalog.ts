import { SORT_KEY_PREFIX } from "../journal/common/dynamo/keys.js";
import type { Item } from "./io.js";

export const CREW_PARTITION = "GROUP#main";
export const JOURNAL_PARTITION = "U#";

export const LEDGER_KINDS = [
  "MEMBER",
  "BASKET",
  "EXPENSE",
  "PAYMENT",
  "COMMENT",
  "TRIP",
  "CHIPS",
  "ROUND",
  "BET",
  "SPIN",
  "RROUND",
  "RBET",
  "RACE",
  "ROCKET",
  "RKBET",
  "RKRUN",
  "BJ",
  "WHEEL",
  "LOG",
] as const;

export const LEDGER_EPHEMERAL = ["PRES", "WS", "WSC"] as const;

export const JOURNAL_KINDS = Object.values(SORT_KEY_PREFIX).map(prefix => prefix.slice(0, -1));

export type Verdict =
  | { action: "copy"; kind: string }
  | { action: "skip"; kind: string; reason: string }
  | { action: "unknown"; kind: string; reason: string };

export const kindOf = (sortKey: string) => sortKey.split("#")[0] ?? "";

export function classifyLedger(item: Item): Verdict {
  const kind = kindOf(item.SK);
  if (item.PK !== CREW_PARTITION)
    return {
      action: "unknown",
      kind,
      reason: `partition ${item.PK.startsWith(JOURNAL_PARTITION) ? "U#<sub>" : item.PK} in the ledger table`,
    };
  if ((LEDGER_EPHEMERAL as readonly string[]).includes(kind))
    return { action: "skip", kind, reason: "live connection or presence" };
  if (item.expiresAt !== undefined) return { action: "skip", kind, reason: "expires on its own" };
  if (!(LEDGER_KINDS as readonly string[]).includes(kind))
    return { action: "unknown", kind, reason: `unknown sort key prefix ${kind}#` };
  if (item.kind !== kind) return { action: "unknown", kind, reason: `kind ${String(item.kind)} under ${kind}#` };
  return { action: "copy", kind };
}

export function classifyJournal(item: Item): Verdict {
  const kind = kindOf(item.SK);
  if (!item.PK.startsWith(JOURNAL_PARTITION) || item.PK.length <= JOURNAL_PARTITION.length)
    return { action: "unknown", kind, reason: `partition ${item.PK} in the journal table` };
  if (!JOURNAL_KINDS.includes(kind)) return { action: "unknown", kind, reason: `unknown sort key prefix ${kind}#` };
  return { action: "copy", kind };
}

export const ownerOf = (item: Item) => item.PK.slice(JOURNAL_PARTITION.length);

export type MediaShape = { kind: "avatar" | "receipt"; owner: string } | null;

export function classifyMedia(key: string): MediaShape {
  const receipt = /^media\/receipts\/([a-z0-9-]+)\/[a-z0-9-]+\.jpg$/.exec(key);
  if (receipt) return { kind: "receipt", owner: receipt[1]! };
  const avatar = /^media\/([a-z0-9-]+)\/[a-z0-9-]+\.jpg$/.exec(key);
  if (avatar && avatar[1] !== "receipts") return { kind: "avatar", owner: avatar[1]! };
  return null;
}
