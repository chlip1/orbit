import { randomUUID } from "node:crypto";
import { temporaryPassword } from "../backend/src/passwords.js";
import { awsCli, LOGIN_PATTERN, remember, tofu } from "./cli.js";

type CognitoUser = { UserAttributes: { Name: string; Value: string }[] };
type MemberItem = { Item?: { name?: { S?: string } } };

const args = process.argv.slice(2);
const byIndex = args.indexOf("--by");
const by = byIndex >= 0 ? args[byIndex + 1] : undefined;
const login = args.filter((_, index) => index !== byIndex && index !== byIndex + 1)[0];
if (!login || !by || !LOGIN_PATTERN.test(login) || !LOGIN_PATTERN.test(by)) {
  console.error("usage: npm run reset-password -- <login> --by <admin login>");
  process.exit(1);
}

const aws = awsCli();
const pool = tofu("cognito_user_pool_id");
const table = tofu("table_name");

const subOf = (username: string) => {
  const user = JSON.parse(aws(["cognito-idp", "admin-get-user", "--user-pool-id", pool, "--username", username]));
  const sub = (user as CognitoUser).UserAttributes.find(attribute => attribute.Name === "sub")?.Value;
  if (!sub) throw new Error(`Cognito returned no sub for ${username}`);
  return sub;
};

const actorId = subOf(by);
const subjectId = subOf(login);
const password = temporaryPassword();

aws([
  "cognito-idp",
  "admin-set-user-password",
  "--user-pool-id",
  pool,
  "--username",
  login,
  "--password",
  password,
  "--no-permanent",
]);
aws(["cognito-idp", "admin-user-global-sign-out", "--user-pool-id", pool, "--username", login]);

const member = JSON.parse(
  aws([
    "dynamodb",
    "get-item",
    "--table-name",
    table,
    "--key",
    JSON.stringify({ PK: { S: "GROUP#main" }, SK: { S: `MEMBER#${subjectId}` } }),
  ]) || "{}",
) as MemberItem;

if (member.Item) {
  const at = new Date().toISOString();
  const id = `${at}_${randomUUID()}`;
  const entry = {
    PK: { S: "GROUP#main" },
    SK: { S: `LOG#${id}` },
    kind: { S: "LOG" },
    id: { S: id },
    at: { S: at },
    actorId: { S: actorId },
    action: { S: "member.password-reset" },
    subjectId: { S: subjectId },
    basketId: { NULL: true },
    title: { S: member.Item.name?.S ?? login },
  };
  aws([
    "dynamodb",
    "put-item",
    "--table-name",
    table,
    "--item",
    JSON.stringify(entry),
    "--condition-expression",
    "attribute_not_exists(SK)",
  ]);
} else {
  console.warn(
    `${login} has no crew profile (journal only): the reset is not in the crew history, only in infra/accounts.local.txt`,
  );
}

remember(`${login}\thasło startowe: ${password}\t(reset przez ${by}, ${new Date().toISOString()}, ważne 7 dni)`);
console.log(
  `reset ${login}: signed out everywhere, must set a new password at next sign-in → infra/accounts.local.txt`,
);
