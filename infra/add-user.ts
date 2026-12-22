import { temporaryPassword } from "../backend/src/passwords.js";
import { awsCli, LOGIN_PATTERN, remember, tofu } from "./cli.js";

type CreatedUser = { User: { Attributes: { Name: string; Value: string }[] } };

const args = process.argv.slice(2);
const journalOnly = args.includes("--journal-only");
const [login, ...nameParts] = args.filter(arg => arg !== "--journal-only");
const name = nameParts.join(" ");
if (!login || !name || !LOGIN_PATTERN.test(login)) {
  console.error('usage: npm run add-user -- <login> "<Display name>" [--journal-only]');
  process.exit(1);
}

const aws = awsCli();
const pool = tofu("cognito_user_pool_id");
const table = tofu("table_name");
const password = temporaryPassword();

const created = JSON.parse(
  aws([
    "cognito-idp",
    "admin-create-user",
    "--user-pool-id",
    pool,
    "--username",
    login,
    "--temporary-password",
    password,
    "--message-action",
    "SUPPRESS",
  ]),
);
const sub = (created as CreatedUser).User.Attributes.find(attribute => attribute.Name === "sub")?.Value;
if (!sub) throw new Error(`Cognito returned no sub for ${login}`);

if (journalOnly) {
  remember(`${name}\tlogin: ${login}\thasło startowe: ${password}\t(tylko dziennik, ważne 7 dni)`);
  console.log(`created ${login} (${name}), journal only, sub ${sub} → infra/accounts.local.txt`);
  process.exit(0);
}

const item = {
  PK: { S: "GROUP#main" },
  SK: { S: `MEMBER#${sub}` },
  kind: { S: "MEMBER" },
  id: { S: sub },
  name: { S: name },
  login: { S: login },
  photoKey: { NULL: true },
  createdAt: { S: new Date().toISOString() },
};
aws([
  "dynamodb",
  "put-item",
  "--table-name",
  table,
  "--item",
  JSON.stringify(item),
  "--condition-expression",
  "attribute_not_exists(SK)",
]);

remember(`${name}\tlogin: ${login}\thasło startowe: ${password}\t(ważne 7 dni)`);
console.log(`created ${login} (${name}) → infra/accounts.local.txt`);
