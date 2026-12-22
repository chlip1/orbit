process.env.TABLE_NAME = process.env.TABLE_NAME ?? "orbit-smoke";
process.env.LOG_LEVEL = process.env.LOG_LEVEL ?? "error";

type Claims = Record<string, string>;
type Request = {
  rawPath: string;
  requestContext: { http: { method: string; path: string }; authorizer?: { jwt: { claims: Claims } } };
  body?: string;
};
type Response = { statusCode: number; body?: string };

const bundle = new URL("../dist/handler.mjs", import.meta.url).href;
const { handler } = (await import(bundle)) as { handler: (event: Request) => Promise<Response> };

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) failures += 1;
  const detail = pass ? "" : `\n     expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail}`);
}

const request = (
  method: string,
  path: string,
  { claims, body }: { claims?: Claims; body?: unknown } = {},
): Request => ({
  rawPath: path,
  requestContext: {
    http: { method, path },
    ...(claims ? { authorizer: { jwt: { claims } } } : {}),
  },
  ...(body ? { body: JSON.stringify(body) } : {}),
});

const status = (response: Response) => response.statusCode;
const body = (response: Response) => JSON.parse(response.body ?? "{}");

check("health needs no token", status(await handler(request("GET", "/v1/health"))), 200);
check("unknown route is 404", status(await handler(request("GET", "/v1/nope", { claims: { sub: "u1" } }))), 404);

const noToken = await handler(request("GET", "/v1/todos"));
check("journal without a token is 401", status(noToken), 401);
check("journal errors keep their format", body(noToken).errorMessage, "Missing token subject.");
check("ledger without a token is 401", body(await handler(request("GET", "/v1/state"))).error, "unauthorized");

check(
  "a resubmitted payment with a non-string proof is rejected before the database",
  status(
    await handler(
      request("POST", "/v1/payments/payment-123456/resubmit", { claims: { sub: "u1" }, body: { proofKey: 5 } }),
    ),
  ),
  400,
);

check(
  "empty task is rejected before the database",
  status(await handler(request("POST", "/v1/todos", { claims: { sub: "u1" }, body: { text: "" } }))),
  400,
);
const rejectedTodo = (todo: unknown) => handler(request("POST", "/v1/todos", { claims: { sub: "u1" }, body: todo }));
check("journal validation messages stay readable", body(await rejectedTodo({ text: " " })), {
  errorMessage: "text: String must contain at least 1 character(s)",
});
check(
  "journal enum messages list the options",
  body(await rejectedTodo({ text: "x", repeat: "yearly" })).errorMessage,
  "repeat: Invalid enum value. Expected 'daily' | 'weekly' | 'monthly', received 'yearly'",
);
const rejectedExpense = await handler(
  request("POST", "/v1/expenses", { claims: { sub: "u1" }, body: { title: "Pizza", amountCents: 1.5 } }),
);
check(
  "ledger rejects bad input with a code",
  [status(rejectedExpense), body(rejectedExpense)],
  [400, { error: "invalid_input" }],
);
check(
  "malformed date in a habit log is rejected",
  status(await handler(request("PUT", "/v1/habits/log/2026-13-99", { claims: { sub: "u1" }, body: { habitIds: [] } }))),
  400,
);

const trainee = { sub: "u1", "cognito:groups": "[workouts]" };
const plain = { sub: "u2" };
check(
  "features follow the Cognito group",
  body(await handler(request("GET", "/v1/me", { claims: trainee }))).features,
  ["workouts"],
);
check("other accounts get no features", body(await handler(request("GET", "/v1/me", { claims: plain }))).features, []);
check(
  "workouts are closed to other accounts",
  status(await handler(request("GET", "/v1/workouts", { claims: plain }))),
  403,
);
check(
  "the workout gate lets its group through to validation",
  status(
    await handler(request("PUT", "/v1/workouts/2026-13-99", { claims: trainee, body: { plan: "a", exercises: [] } })),
  ),
  400,
);

console.log(failures === 0 ? "\nall passed" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
