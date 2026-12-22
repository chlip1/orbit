import { mapAccounts, type AccountRow, type Accounts, type ToCreate } from "./accounts.js";
import {
  classifyJournal,
  classifyLedger,
  classifyMedia,
  CREW_PARTITION,
  JOURNAL_PARTITION,
  ownerOf,
} from "./catalog.js";
import type { Config, Overrides } from "./config.js";
import { digestOf, hashOf, sha, type Digest } from "./digest.js";
import type { Io, Item, ObjectInfo, PoolUser } from "./io.js";
import { mediaKeysIn, referencedIds, rewriter } from "./rewrite.js";

export type Snapshot = {
  ledgerItems: Item[];
  journalItems: Item[];
  objects: ObjectInfo[];
  ledgerUsers: PoolUser[];
  journalUsers: PoolUser[];
  targetUsers: PoolUser[];
  targetItems: Item[];
  targetObjects: ObjectInfo[];
};

export type PlannedItem = { PK: string; SK: string; group: string; hash: string };
export type PlannedObject = { from: string; to: string; group: string; size: number; etag: string };

export type Plan = {
  version: 1;
  createdAt: string;
  simulated: boolean;
  config: Config;
  accounts: AccountRow[];
  toCreate: ToCreate[];
  source: Record<string, Digest>;
  expected: Record<string, Digest>;
  skipped: Record<string, number>;
  kept: string[];
  writes: PlannedItem[];
  media: PlannedObject[];
  warnings: string[];
  problems: string[];
  fingerprint: string;
};

export type Built = { plan: Plan; items: Map<string, Item> };

export const keyId = (key: { PK: string; SK: string }) => `${key.PK}\u0000${key.SK}`;

const bump = (counts: Record<string, number>, key: string) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

export function targetPartitions(accounts: Pick<Accounts, "journal">): string[] {
  return [CREW_PARTITION, ...[...new Set(accounts.journal.values())].map(sub => `${JOURNAL_PARTITION}${sub}`)];
}

function memberEntries(items: Item[]): { id: string; name: string | null }[] {
  return items
    .filter(item => item.PK === CREW_PARTITION && item.kind === "MEMBER" && typeof item.id === "string")
    .map(item => ({ id: item.id as string, name: typeof item.name === "string" ? item.name : null }));
}

export function accountsOf(snapshot: Omit<Snapshot, "targetItems" | "targetObjects">, overrides: Overrides): Accounts {
  const journalCounts = new Map<string, number>();
  for (const item of snapshot.journalItems)
    if (item.PK.startsWith(JOURNAL_PARTITION))
      journalCounts.set(ownerOf(item), (journalCounts.get(ownerOf(item)) ?? 0) + 1);
  return mapAccounts({
    ledgerUsers: snapshot.ledgerUsers,
    journalUsers: snapshot.journalUsers,
    targetUsers: snapshot.targetUsers,
    members: memberEntries(snapshot.ledgerItems),
    journalOwners: [...journalCounts.keys()].sort(),
    journalCounts,
    overrides,
  });
}

export function assumeAccounts(snapshot: Snapshot, overrides: Overrides): { snapshot: Snapshot; overrides: Overrides } {
  const accounts = accountsOf(snapshot, overrides);
  const journal = { ...overrides.journal };
  const extra = new Map<string, PoolUser>();
  const placeholder = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  for (const row of accounts.rows) {
    if (row.status === "unmapped")
      journal[row.oldSub] = `journal-${Object.keys(journal).length - Object.keys(overrides.journal).length + 1}`;
    const login = row.status === "unmapped" ? journal[row.oldSub]! : row.status === "missing" ? row.newLogin! : null;
    if (login && !extra.has(login))
      extra.set(login, {
        username: login,
        sub: placeholder(extra.size + 1),
        name: null,
        email: null,
        enabled: true,
        status: "SIMULATED",
      });
  }
  return {
    snapshot: { ...snapshot, targetUsers: [...snapshot.targetUsers, ...extra.values()] },
    overrides: { ...overrides, journal },
  };
}

export function buildPlan(
  snapshot: Snapshot,
  config: Config,
  overrides: Overrides,
  now = new Date(),
  simulated = false,
): Built {
  const accounts = accountsOf(snapshot, overrides);
  const problems = [...accounts.problems];
  const warnings = [...accounts.warnings];
  const skipped: Record<string, number> = {};
  const unknown: Record<string, number> = {};
  const sourceEntries: { group: string; id: string; hash: string }[] = [];
  const items = new Map<string, Item>();
  const writes: PlannedItem[] = [];
  const kept: string[] = [];
  const leftovers: Record<string, number> = {};
  const loginOf = (sub: string) => accounts.newLogins.get(sub) ?? "?";
  const stale = [...accounts.oldSubs].filter(sub => !accounts.keptIds.has(sub) && !accounts.pendingIds.has(sub));

  const ledgerRewrite = rewriter(accounts.ledger);
  const journalRewrite = rewriter(accounts.journal);
  const existing = new Map(snapshot.targetItems.map(item => [keyId(item), item]));
  const mappedMembers = new Set(accounts.ledger.values());

  const add = (item: Item, group: string) => {
    const id = keyId(item);
    if (items.has(id)) {
      problems.push(`two source items land on the same key in ${group}`);
      return;
    }
    const left = referencedIds(item, stale);
    if (left.size > 0) bump(leftovers, group);
    const taken = existing.get(id);
    if (taken) {
      if (item.kind === "MEMBER" && mappedMembers.has(String(item.id)) && taken.kind === "MEMBER") {
        kept.push(loginOf(String(item.id)));
        return;
      }
      problems.push(`key already taken in the target: ${group}`);
      return;
    }
    items.set(id, item);
    writes.push({ PK: item.PK, SK: item.SK, group, hash: hashOf(item) });
  };

  for (const item of snapshot.ledgerItems) {
    const verdict = classifyLedger(item);
    const sourceGroup = `ledger ${verdict.kind}#`;
    sourceEntries.push({ group: sourceGroup, id: keyId(item), hash: hashOf(item) });
    if (verdict.action === "skip") {
      bump(skipped, `${sourceGroup} (${verdict.reason})`);
      continue;
    }
    if (verdict.action === "unknown") {
      bump(unknown, `${sourceGroup}: ${verdict.reason}`);
      continue;
    }
    const next = ledgerRewrite(item) as Item;
    if (next.PK !== CREW_PARTITION) {
      problems.push(`a ledger item would leave ${CREW_PARTITION}`);
      continue;
    }
    if (
      next.kind === "MEMBER" &&
      typeof next.id === "string" &&
      accounts.newLogins.has(next.id) &&
      mappedMembers.has(next.id)
    )
      next.login = loginOf(next.id);
    add(next, sourceGroup);
  }

  for (const item of snapshot.journalItems) {
    const verdict = classifyJournal(item);
    const owner = item.PK.startsWith(JOURNAL_PARTITION) ? ownerOf(item) : "";
    const newSub = accounts.journal.get(owner);
    const sourceGroup = `journal ${verdict.kind}#`;
    sourceEntries.push({ group: sourceGroup, id: keyId(item), hash: hashOf(item) });
    if (verdict.action === "unknown") {
      bump(unknown, `${sourceGroup}: ${verdict.reason}`);
      continue;
    }
    if (!newSub) {
      bump(skipped, `${sourceGroup} (owner not migrated)`);
      continue;
    }
    const next = journalRewrite(item) as Item;
    if (next.PK !== `${JOURNAL_PARTITION}${newSub}`) {
      problems.push(`a journal item would not land in its owner's partition`);
      continue;
    }
    add(next, `journal ${loginOf(newSub)} ${verdict.kind}#`);
  }

  for (const [group, count] of Object.entries(unknown)) problems.push(`${count} unknown item(s): ${group}`);

  const targetKeys = new Set(snapshot.targetObjects.map(object => object.key));
  const media: PlannedObject[] = [];
  const keyRewrite = rewriter(accounts.ledger) as (key: string) => string;
  const unknownMedia = new Set<string>();
  for (const object of snapshot.objects) {
    const shape = classifyMedia(object.key);
    sourceEntries.push({ group: `media ${shape?.kind ?? "?"}`, id: object.key, hash: `${object.size}:${object.etag}` });
    if (!shape) {
      unknownMedia.add(object.key.split("/").slice(0, 2).join("/"));
      continue;
    }
    const to = keyRewrite(object.key);
    if (referencedIds(to, stale).size > 0) bump(leftovers, `media ${shape.kind}`);
    if (targetKeys.has(to)) {
      problems.push(`media key already taken in the target bucket (${shape.kind})`);
      continue;
    }
    media.push({ from: object.key, to, group: `media ${shape.kind}`, size: object.size, etag: object.etag });
  }
  if (unknownMedia.size > 0) problems.push(`${unknownMedia.size} unknown media prefix(es) in the source bucket`);
  for (const [group, count] of Object.entries(leftovers))
    problems.push(`${count} item(s) in ${group} still reference an old account id`);

  const copied = new Set(media.map(object => object.to));
  const dangling = new Set<string>();
  for (const item of items.values())
    for (const key of mediaKeysIn(item)) if (!copied.has(key) && !targetKeys.has(key)) dangling.add(key);
  if (dangling.size > 0)
    warnings.push(
      `${dangling.size} photo or receipt key(s) in records have no file in the source bucket; they stay broken as they are today`,
    );
  if (kept.length > 0)
    warnings.push(`crew profile already in the target, kept as is (old name and photo not copied): ${kept.join(", ")}`);

  const expected = digestOf([
    ...writes.map(write => ({ group: write.group, id: keyId(write), hash: write.hash })),
    ...media.map(object => ({ group: object.group, id: object.to, hash: `${object.size}:${object.etag}` })),
  ]);
  const body = { config, writes, media, kept: [...kept].sort(), problems, simulated };
  const plan: Plan = {
    version: 1,
    createdAt: now.toISOString(),
    simulated,
    config,
    accounts: accounts.rows,
    toCreate: accounts.toCreate,
    source: digestOf(sourceEntries),
    expected,
    skipped,
    kept: body.kept,
    writes,
    media,
    warnings,
    problems,
    fingerprint: sha(JSON.stringify(body)).slice(0, 32),
  };
  return { plan, items };
}

export async function collect(io: Io, config: Config, overrides: Overrides): Promise<Snapshot> {
  const [ledgerItems, journalItems, objects, ledgerUsers, journalUsers, targetUsers, targetObjects] = await Promise.all(
    [
      io.scan(config.sources.ledger.table),
      io.scan(config.sources.journal.table),
      io.listObjects(config.sources.ledger.mediaBucket),
      io.listUsers(config.sources.ledger.userPool),
      io.listUsers(config.sources.journal.userPool),
      io.listUsers(config.target.userPool),
      io.listObjects(config.target.mediaBucket),
    ],
  );
  const accounts = accountsOf(
    { ledgerItems, journalItems, objects, ledgerUsers, journalUsers, targetUsers },
    overrides,
  );
  const targetItems = (
    await Promise.all(targetPartitions(accounts).map(partition => io.query(config.target.table, partition)))
  ).flat();
  return { ledgerItems, journalItems, objects, ledgerUsers, journalUsers, targetUsers, targetItems, targetObjects };
}
