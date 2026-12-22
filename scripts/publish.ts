import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const output = (name: string) =>
  execFileSync("tofu", ["-chdir=infra", "output", "-raw", name], { encoding: "utf8", cwd: root }).trim();
const profile = process.env.AWS_PROFILE ?? "default";
const run = (args: string[]) => execFileSync("aws", [...args, "--profile", profile], { stdio: "inherit", cwd: root });

const dist = "app/dist";
const FRESH = ["index.html", "manifest.webmanifest", "sw.js", "dzien/index.html", "dzien/sw.js"];
for (const file of FRESH) {
  if (!existsSync(`${root}/${dist}/${file}`)) throw new Error(`${dist}/${file} is missing. Run npm run build first.`);
}

const bucket = output("app_bucket");
const distribution = output("cloudfront_distribution_id");
const immutable = ["--cache-control", "public,max-age=31536000,immutable"];
const fresh = ["--cache-control", "no-cache,must-revalidate"];

run(["s3", "sync", dist, `s3://${bucket}/`, "--delete", ...FRESH.flatMap(file => ["--exclude", file]), ...immutable]);
for (const file of FRESH) run(["s3", "cp", `${dist}/${file}`, `s3://${bucket}/${file}`, ...fresh]);

run(["cloudfront", "create-invalidation", "--distribution-id", distribution, "--paths", "/*"]);
console.log("published");
