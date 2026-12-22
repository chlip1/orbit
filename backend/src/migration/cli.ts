import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { apply, type ManifestEntry } from "./apply.js";
import { configSchema, noOverrides, overridesSchema, readOnlyOf, type Config, type Overrides } from "./config.js";
import { sha } from "./digest.js";
import { guard, type Io } from "./io.js";
import { assumeAccounts, buildPlan, collect, type Plan } from "./plan.js";
import { accountLines, applyLines, planLines, undoLines, verificationLines } from "./report.js";
import { undo } from "./undo.js";
import { verify } from "./verify.js";

export const USAGE = `usage: npm --prefix backend run migrate -- <command> [options]
  accounts                                   who exists in the old pools and who has to be created in the new one
  plan [--out <file>] [--assume-accounts]    dry run: counts, hashes, collisions, unknown types; writes nothing in AWS
  apply --plan <file> --confirm <table>      writes only to empty keys of the target, records a manifest, verifies
  verify [--manifest <dir|latest>]           compares the target with the plan of a run
  undo [--manifest <dir|latest>] [--out <file>]
  undo --plan <file> --confirm <table> [--include-modified]
                                             removes only what the manifest lists, from the target table and bucket
options: --config <file> (migration.config.local.json), --accounts <file> (migration.accounts.local.json), --runs <dir> (migration-runs)`;

type Options = Record<string, string | true>;

export function parseArgs(argv: string[]): { command: string; options: Options } {
  const [command, ...rest] = argv;
  if (!command || command.startsWith("--")) throw new Error(USAGE);
  const options: Options = {};
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index]!;
    if (!flag.startsWith("--")) throw new Error(`unexpected ${flag}\n${USAGE}`);
    const name = flag.slice(2);
    if (name === "include-modified" || name === "assume-accounts") {
      options[name] = true;
      continue;
    }
    const value = rest[index + 1];
    if (value === undefined || value.startsWith("--")) throw new Error(`${flag} needs a value\n${USAGE}`);
    options[name] = value;
    index += 1;
  }
  const known = [
    "config",
    "accounts",
    "runs",
    "out",
    "plan",
    "confirm",
    "manifest",
    "include-modified",
    "assume-accounts",
  ];
  const extra = Object.keys(options).filter(name => !known.includes(name));
  if (extra.length > 0) throw new Error(`unknown option --${extra[0]}\n${USAGE}`);
  return { command, options };
}

const text = (options: Options, name: string) =>
  typeof options[name] === "string" ? (options[name] as string) : undefined;

export type Context = { root: string; makeIo: (config: Config) => Io; log: (line: string) => void; now?: () => Date };

export const CONFIG_FILES = ["migration.config.local.json", "migration.config.json"];

export function configPath(root: string, options: Options): string {
  const chosen = text(options, "config");
  if (chosen) return resolve(root, chosen);
  const found = CONFIG_FILES.map(name => resolve(root, name)).find(path => existsSync(path));
  if (!found)
    throw new Error(
      `no migration config in ${root}: copy migration.config.example.json to migration.config.local.json and fill it in`,
    );
  return found;
}

export function loadConfig(root: string, options: Options): Config {
  return configSchema.parse(JSON.parse(readFileSync(configPath(root, options), "utf8")));
}

export function loadOverrides(root: string, options: Options): Overrides {
  const path = resolve(root, text(options, "accounts") ?? "migration.accounts.local.json");
  if (!existsSync(path)) {
    if (text(options, "accounts")) throw new Error(`no accounts file at ${path}`);
    return noOverrides;
  }
  return overridesSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

function runsDir(root: string, options: Options): string {
  return resolve(root, text(options, "runs") ?? "migration-runs");
}

function manifestDir(root: string, options: Options): string {
  const runs = runsDir(root, options);
  const chosen = text(options, "manifest") ?? "latest";
  if (chosen !== "latest") return resolve(root, chosen);
  const dirs = existsSync(runs)
    ? readdirSync(runs)
        .filter(name => existsSync(join(runs, name, "manifest.jsonl")))
        .sort()
    : [];
  if (dirs.length === 0) throw new Error(`no run with a manifest in ${runs}`);
  return join(runs, dirs.at(-1)!);
}

function readManifest(dir: string): { entries: ManifestEntry[]; raw: string } {
  const raw = readFileSync(join(dir, "manifest.jsonl"), "utf8");
  return {
    raw,
    entries: raw
      .split("\n")
      .filter(Boolean)
      .map(line => JSON.parse(line) as ManifestEntry),
  };
}

export async function main(argv: string[], context: Context): Promise<number> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    context.log((error as Error).message);
    return 2;
  }
  const { command, options } = parsed;
  const { root, log } = context;
  const now = context.now ?? (() => new Date());
  let config: Config;
  try {
    config = loadConfig(root, options);
  } catch (error) {
    log((error as Error).message);
    return 2;
  }
  const overrides = loadOverrides(root, options);
  const io = guard(context.makeIo(config), readOnlyOf(config));

  if (command === "accounts" || command === "plan") {
    const snapshot = await collect(io, config, overrides);
    const simulated = command === "plan" && options["assume-accounts"] === true;
    const assumed = simulated ? assumeAccounts(snapshot, overrides) : { snapshot, overrides };
    const { plan } = buildPlan(assumed.snapshot, config, assumed.overrides, now(), simulated);
    if (command === "accounts") {
      accountLines(plan).forEach(line => log(line));
      return plan.toCreate.length === 0 ? 0 : 1;
    }
    planLines(plan).forEach(line => log(line));
    const out = text(options, "out");
    if (out) {
      writeFileSync(resolve(root, out), `${JSON.stringify(plan, null, 2)}\n`);
      log(`plan saved: ${out}`);
    }
    return plan.problems.length === 0 && !simulated ? 0 : plan.problems.length === 0 ? 3 : 1;
  }

  if (command === "apply") {
    const planPath = text(options, "plan");
    if (!planPath) {
      log(`apply needs --plan <file>\n${USAGE}`);
      return 2;
    }
    if (text(options, "confirm") !== config.target.table) {
      log(`apply needs --confirm ${config.target.table}`);
      return 2;
    }
    const plan = JSON.parse(readFileSync(resolve(root, planPath), "utf8")) as Plan;
    const dir = join(runsDir(root, options), now().toISOString().replace(/[:.]/g, "-"));
    let opened = false;
    const record = (entry: ManifestEntry) => {
      if (!opened) {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, "plan.json"), `${JSON.stringify(plan, null, 2)}\n`);
        opened = true;
        log(`manifest: ${dir}`);
      }
      appendFileSync(join(dir, "manifest.jsonl"), `${JSON.stringify(entry)}\n`);
    };
    log(`APPLY into ${config.target.table} and ${config.target.mediaBucket}`);
    const result = await apply({ io, config, overrides, plan, record, log, now });
    const lines = applyLines(result);
    if (opened) writeFileSync(join(dir, "result.txt"), `${lines.join("\n")}\n`);
    lines.forEach(line => log(line));
    return result.ok ? 0 : 1;
  }

  if (command === "verify") {
    const dir = manifestDir(root, options);
    const plan = JSON.parse(readFileSync(join(dir, "plan.json"), "utf8")) as Plan;
    const result = await verify(io, config, plan);
    verificationLines(result).forEach(line => log(line));
    return result.ok ? 0 : 1;
  }

  if (command === "undo") {
    const planPath = text(options, "plan");
    const execute = planPath !== undefined;
    if (execute && text(options, "confirm") !== config.target.table) {
      log(`undo needs --confirm ${config.target.table}`);
      return 2;
    }
    let dir: string;
    let expectedHash: string | null = null;
    if (planPath) {
      const saved = JSON.parse(readFileSync(resolve(root, planPath), "utf8")) as { manifest: string; sha256: string };
      dir = saved.manifest;
      expectedHash = saved.sha256;
    } else dir = manifestDir(root, options);
    const { entries, raw } = readManifest(dir);
    if (expectedHash !== null && sha(raw) !== expectedHash) {
      log("the manifest changed since the undo plan; plan the undo again");
      return 1;
    }
    log(`manifest: ${dir} (${entries.length} entries)`);
    const result = await undo({ io, config, entries, execute, includeModified: options["include-modified"] === true });
    const lines = undoLines(result, execute);
    lines.forEach(line => log(line));
    if (execute)
      writeFileSync(join(dir, `undo-${now().toISOString().replace(/[:.]/g, "-")}.txt`), `${lines.join("\n")}\n`);
    const out = text(options, "out");
    if (!execute && out) {
      writeFileSync(resolve(root, out), `${JSON.stringify({ manifest: dir, sha256: sha(raw), result }, null, 2)}\n`);
      log(`undo plan saved: ${out}`);
    }
    return result.ok ? 0 : 1;
  }

  log(`unknown command ${command}\n${USAGE}`);
  return 2;
}
