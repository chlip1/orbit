# API contract

Every call goes to `/v1/*` on the app's own origin, with the Cognito ID token as `Authorization: Bearer …`. The actor is
always the token's `sub`, never a field of the body. The shapes below live once in
[`shared/protocol`](../shared/protocol/src), the package `@orbit/protocol`.

## How the contract is enforced

```mermaid
flowchart LR
  P["shared/protocol<br/>@orbit/protocol (types)"]
  A["app<br/>api.ts, model.ts, day/data/types.ts"]
  B["backend<br/>zod schemas"]
  C["backend/src/contract.ts<br/>compile-time checks"]
  P --> A
  P --> C
  B --> C
```

- **The app** sends and reads only protocol types. `app/src/model.ts`, `app/src/api.ts` and `app/src/day/data/types.ts`
  re-export them, so screens import from where they always did.
- **The backend** keeps validating with zod. [`backend/src/contract.ts`](../backend/src/contract.ts) checks at compile
  time that every request type of the protocol is accepted by its zod schema, and that every journal record the
  backend returns has exactly the protocol's shape. The ledger records (`Member`, `Expense`, `Payment`, `Basket`,
  `Comment`, `LogEntry`, `Snapshot`) are the protocol's types in the backend too, and the handler marks its other
  responses with `satisfies`.
- The package has no runtime code, so it changes neither bundle.

## Ledger

| Call                                  | Body                        | Answer                                    |
| ------------------------------------- | --------------------------- | ----------------------------------------- |
| `GET /state`                          |                             | `StateResponse`                           |
| `POST /expenses`, `PUT /expenses/:id` | `ExpenseDraft`              | `Expense`                                 |
| `DELETE /expenses/:id`                |                             | `DeletedResponse`                         |
| `POST /expenses/:id/dispute`          | `DisputeDraft`              | `Expense`                                 |
| `DELETE /expenses/:id/dispute`        |                             | `Expense`                                 |
| `POST /expenses/:id/restore`          |                             | `Expense`                                 |
| `POST /payments`                      | `PaymentDraft`              | `Payment`                                 |
| `POST /payments/:id/confirm`          |                             | `Payment`                                 |
| `POST /payments/:id/resubmit`         | `ResubmitDraft`             | `Payment`                                 |
| `DELETE /payments/:id`                |                             | `Payment` (rejected) or `DeletedResponse` |
| `POST /comments`                      | `CommentDraft`              | `Comment`                                 |
| `POST /baskets`, `PUT /baskets/:id`   | `BasketDraft` (admin)       | `Basket`                                  |
| `DELETE /baskets/:id`                 | (admin)                     | `DeletedResponse`                         |
| `PATCH /members/:id`                  | `MemberPatch` (own profile) | `Member`                                  |
| `POST /members/:id/photo`             |                             | `PhotoUploadResponse`                     |
| `POST /receipts`                      |                             | `ReceiptUploadResponse`                   |
| `POST /admin/users`                   | `NewUserDraft` (admin)      | `NewUserResponse`                         |
| `POST /admin/users/:id/password`      | (admin)                     | `PasswordResponse`                        |
| `GET /trip/:group`                    |                             | `Trip`                                    |

Errors are `{ "error": "<code>" }` with a 4xx status; the app turns the code into Polish in `errorMessage()`
(`app/src/api.ts`).

## Games

`:scope` is a group id or `all`. `GET` with `?here=1` also marks the caller as sitting at the table.

| Game      | Calls                                                                                        | State            |
| --------- | -------------------------------------------------------------------------------------------- | ---------------- |
| Wheel     | `GET /wheel/:scope`, `POST /wheel/:scope/spin` (question, participants, `WheelBill` or null) | `WheelState`     |
| Roulette  | `GET /casino/:scope`, `PUT …/bets` (`CasinoBet[]`), `POST …/ready`, `POST …/grant` (admin)   | `CasinoTable`    |
| Rocket    | `GET /rocket/:scope`, `PUT …/bet`, `POST …/ready`, `POST …/cashout`                          | `RocketState`    |
| Blackjack | `GET /blackjack/:scope`, `PUT …/bet`, `POST …/ready`, `POST …/action` (`BlackjackAction`)    | `BlackjackState` |
| Race      | `GET /race/:scope`, `PUT …/bets` (`RaceBet[]`), `POST …/ready`                               | `RaceState`      |

`DELETE /presence/:scope/:game` leaves a table. Live updates come over the WebSocket API (`join`, `ping`; the server
sends `joined` and `changed`). The game states are assembled in `backend/src/casino.ts` and `games.ts`; the contract
checks their inputs and the stored wheel spin, not yet the assembled states.

## Journal

Every journal call reads and writes only under `U#<sub>` ([journal](journal.md)). Errors are
`{ "errorMessage": "…" }`.

| Call                                                             | Body                                      | Answer                                    |
| ---------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------- |
| `GET /me`                                                        |                                           | `{ features: Feature[] }`                 |
| `GET /todos`, `POST /todos`                                      | `TodoInput`                               | `Todo[]`, `Todo`                          |
| `PATCH /todos/:id`, `DELETE /todos/:id`                          | `TodoPatch`                               | `Todo`, 204                               |
| `GET /habits`, `POST /habits`                                    | `HabitInput`                              | `Habit[]`, `Habit`                        |
| `PATCH /habits/:id`, `DELETE /habits/:id`                        | `HabitPatch`                              | `Habit`, 204                              |
| `GET /habits/log`, `PUT /habits/log/:date`                       | `{ habitIds }`                            | `{ log: HabitLog }`, `{ date, habitIds }` |
| `GET /notes`, `POST /notes`                                      | `{ text, day? }`                          | `NoteEntry[]`, `NoteEntry`                |
| `PATCH /notes/:id`, `DELETE /notes/:id`                          | `{ text }`                                | `NoteEntry`, 204                          |
| `GET /goals`, `POST /goals`                                      | `{ week, text }`                          | `Goal[]`, `Goal`                          |
| `PATCH /goals/:id`, `DELETE /goals/:id`                          | `{ text?, done? }`                        | `Goal`, 204                               |
| `GET /events`, `POST /events`                                    | `EventInput`                              | `CalendarEvent[]`, `CalendarEvent`        |
| `PATCH /events/:id`, `DELETE /events/:id`                        | `EventPatch`                              | `CalendarEvent`, 204                      |
| `GET /workouts`, `PUT /workouts/:date`, `DELETE /workouts/:date` | `WorkoutInput` (Cognito group `workouts`) | `WorkoutSession[]`, `WorkoutSession`, 204 |

## Changing the contract

1. Change the type in `shared/protocol/src` (`ledger.ts`, `journal.ts` or `games.ts`).
2. Run `npm run typecheck`. The backend fails in `contract.ts` until its zod schema accepts or returns the new shape;
   the app fails wherever a screen sends or reads it.
3. Keep old clients in mind: the installed app on somebody's phone may be a version behind. Add fields as optional
   first, and make the server read old records (see `normalizeExpense()` and `normalizePayment()`).
4. A new check belongs in `contract.ts`, next to the others.
