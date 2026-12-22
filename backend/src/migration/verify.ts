import { JOURNAL_KINDS, CREW_PARTITION, JOURNAL_PARTITION, kindOf, LEDGER_EPHEMERAL, LEDGER_KINDS } from "./catalog.js";
import type { Config } from "./config.js";
import { digestOf, hashOf, type Digest } from "./digest.js";
import type { Io, Item } from "./io.js";
import { keyId, type Plan } from "./plan.js";

export type Verification = {
  ok: boolean;
  expected: Record<string, Digest>;
  actual: Record<string, Digest>;
  missing: number;
  changed: number;
  mediaMissing: number;
  mediaChanged: number;
  misplaced: number;
};

function misplacedIn(items: Item[]): number {
  const ledger = new Set<string>([...LEDGER_KINDS, ...LEDGER_EPHEMERAL]);
  const journal = new Set(JOURNAL_KINDS);
  return items.filter(item => {
    const kind = kindOf(item.SK);
    if (item.PK === CREW_PARTITION) return !ledger.has(kind) || item.kind !== kind;
    if (item.PK.startsWith(JOURNAL_PARTITION))
      return !journal.has(kind) || (ledger.has(kind) && item.kind !== undefined);
    return false;
  }).length;
}

export async function verify(io: Io, config: Config, plan: Plan): Promise<Verification> {
  const partitions = [...new Set([CREW_PARTITION, ...plan.writes.map(write => write.PK)])];
  const found = (await Promise.all(partitions.map(partition => io.query(config.target.table, partition)))).flat();
  const byKey = new Map(found.map(item => [keyId(item), item]));
  let missing = 0;
  let changed = 0;
  const entries: { group: string; id: string; hash: string }[] = [];
  for (const write of plan.writes) {
    const item = byKey.get(keyId(write));
    if (!item) {
      missing += 1;
      continue;
    }
    const hash = hashOf(item);
    if (hash !== write.hash) changed += 1;
    entries.push({ group: write.group, id: keyId(write), hash });
  }
  let mediaMissing = 0;
  let mediaChanged = 0;
  for (const object of plan.media) {
    const head = await io.headObject(config.target.mediaBucket, object.to);
    if (!head) {
      mediaMissing += 1;
      continue;
    }
    const etag = object.etag.includes("-") ? object.etag : head.etag;
    if (head.size !== object.size || etag !== object.etag) mediaChanged += 1;
    entries.push({ group: object.group, id: object.to, hash: `${head.size}:${etag}` });
  }
  const actual = digestOf(entries);
  const misplaced = misplacedIn(found);
  const ok =
    missing === 0 &&
    changed === 0 &&
    mediaMissing === 0 &&
    mediaChanged === 0 &&
    misplaced === 0 &&
    JSON.stringify(actual) === JSON.stringify(plan.expected);
  return { ok, expected: plan.expected, actual, missing, changed, mediaMissing, mediaChanged, misplaced };
}
