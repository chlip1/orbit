import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import type { run } from "../src/migration/run";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outfile = resolve(root, "dist-migration", "run.mjs");

await build({
  absWorkingDir: root,
  entryPoints: [resolve(root, "src/migration/run.ts")],
  outfile,
  bundle: true,
  packages: "external",
  platform: "node",
  target: "node22",
  format: "esm",
  logLevel: "warning",
});

const { run: migrate } = (await import(pathToFileURL(outfile).href)) as { run: typeof run };
process.exitCode = await migrate(root, process.argv.slice(2));
