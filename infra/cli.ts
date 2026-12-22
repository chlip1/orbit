import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

export const tofu = (name: string) =>
  execFileSync("tofu", ["output", "-raw", name], { encoding: "utf8", cwd: import.meta.dirname }).trim();

const profile = process.env.AWS_PROFILE ?? "default";

export function awsCli() {
  const region = tofu("region");
  return (args: string[]) =>
    execFileSync("aws", [...args, "--profile", profile, "--region", region, "--output", "json"], { encoding: "utf8" });
}

export const LOGIN_PATTERN = /^[a-z0-9._-]{2,30}$/;

export function remember(line: string) {
  appendFileSync(new URL("./accounts.local.txt", import.meta.url), `${line}\n`);
}
