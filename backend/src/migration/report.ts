import type { ApplyResult } from "./apply.js";
import type { Plan } from "./plan.js";
import type { UndoResult } from "./undo.js";
import type { Verification } from "./verify.js";

const pad = (text: string, width: number) => text.padEnd(width);

function digests(title: string, values: Record<string, { count: number; sha256: string }>): string[] {
  const entries = Object.entries(values);
  if (entries.length === 0) return [`${title}: none`];
  const width = Math.max(...entries.map(([group]) => group.length));
  return [
    `${title}:`,
    ...entries.map(
      ([group, digest]) => `  ${pad(group, width)}  ${String(digest.count).padStart(5)}  ${digest.sha256}`,
    ),
  ];
}

export function accountLines(plan: Pick<Plan, "accounts" | "toCreate">): string[] {
  const lines = ["accounts (source, old login → new login: status):"];
  for (const row of plan.accounts)
    lines.push(
      `  ${pad(row.source, 7)}  ${pad(row.oldLogin ?? "(no login)", 24)} → ${pad(row.newLogin ?? "-", 16)} ${pad(row.status, 8)}${row.items === null ? "" : ` ${row.items} item(s)`}`.trimEnd(),
    );
  if (plan.toCreate.length > 0) {
    lines.push("create these accounts first (journal only: the migration writes the crew profile itself):");
    for (const account of plan.toCreate)
      lines.push(`  npm run add-user -- ${account.login} ${JSON.stringify(account.name)} --journal-only`);
  }
  return lines;
}

export function planLines(plan: Plan): string[] {
  const c = plan.config;
  return [
    `DRY RUN ${plan.createdAt}: nothing is written${plan.simulated ? " (SIMULATED: missing accounts replaced by placeholders, cannot be applied)" : ""}`,
    `ledger  ${c.sources.ledger.table} + ${c.sources.ledger.mediaBucket} (pool ${c.sources.ledger.userPool})`,
    `journal ${c.sources.journal.table} (pool ${c.sources.journal.userPool})`,
    `target  ${c.target.table} + ${c.target.mediaBucket} (pool ${c.target.userPool})`,
    ...accountLines(plan),
    ...digests("source (group, count, sha256)", plan.source),
    ...digests("to write (group, count, sha256 after rewriting ids)", plan.expected),
    ...(Object.keys(plan.skipped).length > 0
      ? ["skipped:", ...Object.entries(plan.skipped).map(([group, count]) => `  ${group}: ${count}`)]
      : ["skipped: none"]),
    `items to write: ${plan.writes.length}, media to copy: ${plan.media.length}`,
    ...plan.warnings.map(warning => `warning: ${warning}`),
    ...plan.problems.map(problem => `PROBLEM: ${problem}`),
    plan.problems.length === 0
      ? `ready: fingerprint ${plan.fingerprint}`
      : `blocked: ${plan.problems.length} problem(s), apply will refuse`,
  ];
}

export function verificationLines(verification: Verification): string[] {
  return [
    ...digests("verified in the target (group, count, sha256)", verification.actual),
    `missing ${verification.missing}, changed ${verification.changed}, media missing ${verification.mediaMissing}, media changed ${verification.mediaChanged}, misplaced ${verification.misplaced}`,
    verification.ok
      ? "verification OK: counts and hashes match the plan"
      : "verification FAILED: compare the lines above with the plan",
  ];
}

export function applyLines(result: ApplyResult): string[] {
  return [
    `written ${result.written} item(s), copied ${result.copied} object(s)`,
    ...(result.verification ? verificationLines(result.verification) : []),
    result.ok ? "APPLY OK" : `APPLY STOPPED: ${result.reason}`,
  ];
}

export function undoLines(result: UndoResult, execute: boolean): string[] {
  const part = (name: string, counts: UndoResult["items"]) =>
    `${name}: ${execute ? `removed ${counts.removed} of ${counts.remove}` : `would remove ${counts.remove}`}, already gone ${counts.gone}, changed since apply ${counts.modified}`;
  return [
    execute ? "UNDO" : "UNDO DRY RUN: nothing is removed",
    part("items", result.items),
    part("objects", result.objects),
    ...(result.items.modified + result.objects.modified > 0
      ? ["entries changed since apply are kept unless --include-modified is given"]
      : []),
    result.ok ? "done" : `refused: ${result.reason}`,
  ];
}
