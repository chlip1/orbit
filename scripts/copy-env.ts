import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const output = (name: string) =>
  execFileSync("tofu", ["-chdir=infra", "output", "-raw", name], { encoding: "utf8", cwd: root }).trim();

writeFileSync(
  new URL(".env.local", root),
  [
    `VITE_COGNITO_REGION=${output("region")}`,
    `VITE_COGNITO_CLIENT_ID=${output("cognito_client_id")}`,
    `VITE_WS_URL=${output("ws_url")}`,
    `VITE_DEV_ORIGIN=${output("app_url")}`,
    "",
  ].join("\n"),
);
console.log("wrote .env.local");
