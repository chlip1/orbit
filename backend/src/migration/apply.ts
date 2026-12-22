import type { Config, Overrides } from "./config.js";
import type { Io } from "./io.js";
import { buildPlan, collect, keyId, type Plan } from "./plan.js";
import { verify, type Verification } from "./verify.js";

export type ManifestEntry =
  | { type: "item"; table: string; PK: string; SK: string; hash: string; at: string }
  | { type: "object"; bucket: string; key: string; etag: string; size: number; at: string };

export type ApplyResult = {
  ok: boolean;
  written: number;
  copied: number;
  reason: string | null;
  verification: Verification | null;
};

export type ApplyOptions = {
  io: Io;
  config: Config;
  overrides: Overrides;
  plan: Plan;
  record: (entry: ManifestEntry) => void;
  log: (line: string) => void;
  now?: () => Date;
};

const refuse = (reason: string): ApplyResult => ({ ok: false, written: 0, copied: 0, reason, verification: null });

export async function apply({
  io,
  config,
  overrides,
  plan,
  record,
  log,
  now = () => new Date(),
}: ApplyOptions): Promise<ApplyResult> {
  if (plan.simulated) return refuse("a plan made with --assume-accounts cannot be applied");
  if (plan.problems.length > 0) return refuse("the plan has problems; fix them and plan again");
  if (JSON.stringify(plan.config) !== JSON.stringify(config))
    return refuse("the plan was made for a different configuration");
  const fresh = buildPlan(await collect(io, config, overrides), config, overrides);
  if (fresh.plan.problems.length > 0) return refuse(`problems now: ${fresh.plan.problems.join("; ")}`);
  if (fresh.plan.fingerprint !== plan.fingerprint)
    return refuse("the source or the target changed since the plan; plan again");

  let written = 0;
  for (const write of plan.writes) {
    const item = fresh.items.get(keyId(write));
    if (!item) return { ok: false, written, copied: 0, reason: "an item of the plan is gone", verification: null };
    const done = await io.putIfAbsent(config.target.table, item);
    if (!done)
      return {
        ok: false,
        written,
        copied: 0,
        reason: `a key was taken during apply (${write.group}); undo or plan again`,
        verification: null,
      };
    record({
      type: "item",
      table: config.target.table,
      PK: write.PK,
      SK: write.SK,
      hash: write.hash,
      at: now().toISOString(),
    });
    written += 1;
  }
  log(`items written: ${written}`);

  let copied = 0;
  for (const object of plan.media) {
    const body = await io.getObject(config.sources.ledger.mediaBucket, object.from);
    const etag = await io.putObjectIfAbsent(config.target.mediaBucket, object.to, body);
    if (etag === null)
      return {
        ok: false,
        written,
        copied,
        reason: `a media key was taken during apply (${object.group}); undo or plan again`,
        verification: null,
      };
    record({
      type: "object",
      bucket: config.target.mediaBucket,
      key: object.to,
      etag,
      size: body.body.byteLength,
      at: now().toISOString(),
    });
    copied += 1;
  }
  log(`media copied: ${copied}`);

  const verification = await verify(io, config, plan);
  return {
    ok: verification.ok,
    written,
    copied,
    reason: verification.ok ? null : "verification found differences",
    verification,
  };
}
