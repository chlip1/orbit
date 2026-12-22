import type { Overrides } from "./config.js";
import type { PoolUser } from "./io.js";

export type Source = "ledger" | "journal";

export type AccountStatus = "mapped" | "missing" | "unmapped" | "kept" | "skipped" | "orphan" | "unused" | "unknown";

export type AccountRow = {
  source: Source;
  oldLogin: string | null;
  oldSub: string;
  name: string | null;
  newLogin: string | null;
  newSub: string | null;
  status: AccountStatus;
  items: number | null;
};

export type ToCreate = { login: string; name: string };

export type Accounts = {
  rows: AccountRow[];
  ledger: Map<string, string>;
  journal: Map<string, string>;
  newLogins: Map<string, string>;
  keptIds: Set<string>;
  pendingIds: Set<string>;
  oldSubs: Set<string>;
  toCreate: ToCreate[];
  problems: string[];
  warnings: string[];
};

export type AccountsInput = {
  ledgerUsers: PoolUser[];
  journalUsers: PoolUser[];
  targetUsers: PoolUser[];
  members: { id: string; name: string | null }[];
  journalOwners: string[];
  journalCounts?: Map<string, number>;
  overrides: Overrides;
};

const OPAQUE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

function labelOf(user: PoolUser | null): string | null {
  if (!user) return null;
  if (!OPAQUE.test(user.username)) return user.username;
  return user.email ? maskEmail(user.email) : "(no login)";
}

function overrideFor(
  table: Record<string, string | null>,
  user: PoolUser | null,
  sub: string,
): string | null | undefined {
  for (const key of [user?.username, user?.email, sub]) if (key && key in table) return table[key];
  return undefined;
}

export function mapAccounts(input: AccountsInput): Accounts {
  const result: Accounts = {
    rows: [],
    ledger: new Map(),
    journal: new Map(),
    newLogins: new Map(),
    keptIds: new Set(),
    pendingIds: new Set(),
    oldSubs: new Set([...input.ledgerUsers, ...input.journalUsers].map(user => user.sub)),
    toCreate: [],
    problems: [],
    warnings: [],
  };
  const targets = new Map(input.targetUsers.map(user => [user.username, user]));
  const creating = new Map<string, ToCreate>();
  const memberNames = new Map(input.members.map(member => [member.id, member.name]));

  const resolve = (source: Source, users: PoolUser[], ids: string[], map: Map<string, string>) => {
    const bySub = new Map(users.map(user => [user.sub, user]));
    const overrides = input.overrides[source];
    const explicit = new Set<string>();
    for (const oldSub of ids) {
      const user = bySub.get(oldSub) ?? null;
      const oldLogin = labelOf(user);
      const name = memberNames.get(oldSub) ?? user?.name ?? null;
      const override = overrideFor(overrides, user, oldSub);
      const items = source === "journal" ? (input.journalCounts?.get(oldSub) ?? null) : null;
      const row: AccountRow = { source, oldLogin, oldSub, name, newLogin: null, newSub: null, status: "mapped", items };
      result.rows.push(row);
      if (override === null) {
        row.status = source === "ledger" ? "kept" : "skipped";
        if (source === "ledger") result.keptIds.add(oldSub);
        continue;
      }
      if (!user && override === undefined) {
        if (source === "ledger") {
          row.status = "orphan";
          result.keptIds.add(oldSub);
          result.warnings.push(
            `ledger member ${name ?? "?"} has no account in the old pool; the id stays and nobody can sign in as them`,
          );
        } else {
          row.status = "unknown";
          result.problems.push(
            `a journal belongs to an account missing from the old pool; map its sub in the accounts file or set it to null to leave it out`,
          );
        }
        continue;
      }
      if (override === undefined && user && OPAQUE.test(user.username)) {
        row.status = "unmapped";
        result.pendingIds.add(oldSub);
        result.problems.push(
          `${source} account ${oldLogin} signs in with an e-mail; name its new login in the accounts file (${source}: { "<e-mail>": "<login>" })`,
        );
        continue;
      }
      const newLogin = override ?? user!.username;
      row.newLogin = newLogin;
      const target = targets.get(newLogin);
      if (!target) {
        row.status = "missing";
        result.pendingIds.add(oldSub);
        if (!creating.has(newLogin)) creating.set(newLogin, { login: newLogin, name: name ?? newLogin });
        continue;
      }
      row.newSub = target.sub;
      if (override !== undefined) explicit.add(oldSub);
      map.set(oldSub, target.sub);
      result.newLogins.set(target.sub, newLogin);
    }
    const byTarget = new Map<string, string[]>();
    for (const [oldSub, newSub] of map) byTarget.set(newSub, [...(byTarget.get(newSub) ?? []), oldSub]);
    for (const [newSub, olds] of byTarget) {
      if (olds.length < 2) continue;
      const login = result.newLogins.get(newSub) ?? "?";
      if (source === "journal" && olds.every(old => explicit.has(old)))
        result.warnings.push(
          `${olds.length} old journals are merged into ${login}; same-day keys would block the plan`,
        );
      else result.problems.push(`two old ${source} accounts map to the same new account ${login}`);
    }
  };

  resolve(
    "ledger",
    input.ledgerUsers,
    input.members.map(member => member.id),
    result.ledger,
  );
  resolve("journal", input.journalUsers, input.journalOwners, result.journal);

  const used = new Set(input.members.map(member => member.id));
  for (const user of input.ledgerUsers) {
    if (!used.has(user.sub))
      result.rows.push({
        source: "ledger",
        oldLogin: labelOf(user),
        oldSub: user.sub,
        name: user.name,
        newLogin: null,
        newSub: null,
        status: "unused",
        items: null,
      });
  }
  const owners = new Set(input.journalOwners);
  for (const user of input.journalUsers) {
    if (!owners.has(user.sub))
      result.rows.push({
        source: "journal",
        oldLogin: labelOf(user),
        oldSub: user.sub,
        name: user.name,
        newLogin: null,
        newSub: null,
        status: "unused",
        items: 0,
      });
  }

  result.toCreate = [...creating.values()].sort((left, right) => left.login.localeCompare(right.login));
  if (result.toCreate.length > 0)
    result.problems.push(
      `${result.toCreate.length} account(s) missing in the new pool: ${result.toCreate.map(account => account.login).join(", ")}`,
    );
  return result;
}
