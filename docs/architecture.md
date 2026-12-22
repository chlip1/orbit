# Architecture

Orbit is one AWS stack (`infra/`, OpenTofu, region `eu-central-1`, certificate in `us-east-1`). Every
resource name starts with `var.service_name` (`orbit`).

How the code is organised, built and checked is in [development](development.md); the request and response shapes
are in [API contract](api.md).

## Resources

| Resource                | Name                              | Role                                                                                                         |
| ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| CloudFront distribution | alias `orbit.chlipala.dev`        | One origin for the apps, the photos and the API                                                              |
| CloudFront function     | `orbit-spa-router`                | `/dzien` → `/dzien/`, extensionless routes → `index.html` (or `dzien/index.html`, a copy of the same app)    |
| S3                      | `orbit-app-<account>`             | The one app bundle at the root; `dzien/index.html` and `dzien/sw.js` only keep old journal addresses working |
| S3                      | `orbit-media-<account>`           | Avatars, receipts and trip photos, served under `/media/*`                                                   |
| HTTP API                | `orbit-http-api`                  | `ANY /v1/{proxy+}` behind a Cognito JWT authorizer, `GET /v1/health` open                                    |
| WebSocket API           | `orbit-ws`, stage `live`          | Live games and presence                                                                                      |
| Lambda                  | `orbit-api`                       | The whole backend, Node 22 on arm64                                                                          |
| DynamoDB                | `orbit-data`                      | Single table, `PK`/`SK`, PITR and deletion protection on, TTL on `expiresAt`                                 |
| Cognito                 | `orbit-users`, client `orbit-web` | Admin-only sign-up, groups `admins` and `workouts`                                                           |
| ACM                     | `orbit.chlipala.dev`              | DNS-validated on Cloudflare                                                                                  |

## Request flow

1. The browser signs in against Cognito directly (`app/src/auth.ts`, `USER_PASSWORD_AUTH`) and keeps the
   session in `localStorage` under `orbit.session`. One app, one session: the crew store and the journal
   provider read the same token.
2. Calls go to `/v1/*` on the same origin. CloudFront forwards them to the HTTP API without caching;
   the authorizer checks the ID token.
3. `backend/src/handler.ts` sends journal collections to `backend/src/journal/` and everything else to
   the ledger. The actor is always the token's `sub`, never a field from the body.

## Data

| Partition    | Sort keys                                                                                              | Owner       |
| ------------ | ------------------------------------------------------------------------------------------------------ | ----------- |
| `GROUP#main` | `MEMBER#`, `EXPENSE#`, `PAYMENT#`, `BASKET#`, `COMMENT#`, `TRIP#`, `LOG#`, game and connection records | The crew    |
| `U#<sub>`    | `TODO#`, `HABIT#`, `LOG#<date>` (habit log), `NOTE#`, `GOAL#`, `EVENT#`, `WORKOUT#`                    | One account |

- `GET /v1/state` returns the crew's partition, filtered to what the caller may see; balances, the
  settle-up plan and statistics are computed in the browser (`app/src/ledger.ts`, per group in
  `app/src/groups.ts`).
- Every journal repository is built from the token's `sub` only. `backend/src/journal/isolation.test.ts`
  proves that no route reads or writes outside `U#<caller>`.

## Groups and who sees what

- The crew has a whole-crew ledger (`basketId: null`, „Cała ekipa”) and any number of groups (`BASKET#`,
  in code `basket`). Every expense, payment, comment and log entry belongs to exactly one of them.
- The server decides visibility: `visibleTo()` in `backend/src/model.ts` returns only the caller's groups and
  only their expenses, payments, comments and log. An admin also gets the names and members of groups they are
  not in (to manage them), never their expenses. Accounts without a crew profile get `403 no_profile`.
- The client never widens that: `scopeSnapshot()` in `app/src/groups.ts` refuses a group the person is not a
  member of (also for the admin), so `#/g/<foreign group>` shows „Tej grupy tu nie ma”. Balances are pairwise
  and per group (`standingIn()`); debts of different groups never mix.
- Only admins create, rename, re-member and delete groups (`POST/PUT/DELETE /v1/baskets`); a member with
  expenses or payments in a group cannot be removed and a non-empty group cannot be deleted.
- Tests: `app/src/groups.test.ts` runs the real `visibleTo()` and the client functions together,
  `app/src/groups.ui.test.tsx` renders the crew screens for someone outside a group.

## Frontend

One app in `app/` (React 19, Vite, plain CSS), one router, one session, one service worker, one manifest.

| Path                              | What it is                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `src/design/tokens.css`           | The only token file: colours (dark, light, auto), type, spacing, radii, motion, safe-area, chart colours               |
| `src/design/Icon.tsx`, `Mark.tsx` | Own 24 px line icon set (no emoji in the UI) and the planet mark (solid, empty, intro)                                 |
| `src/styles/`                     | `base.css` (shell, components, intro), `day.css`, `crew.css`, `games.css` (game tables, aliases old names onto tokens) |
| `src/routes.ts`                   | Hash routes and the redirects of old addresses                                                                         |
| `src/shell/`                      | Tab bar / desktop rail, contextual „+”, offline bar, pull to refresh, crew loading and empty states                    |
| `src/day/`                        | Dzień: journal data layer (`data/`), pure logic (`features/`), screens on plain CSS                                    |
| `src/screens/`                    | Ekipa, Ty, Gry and sheets (expense with its own amount keypad, payment, group)                                         |
| `src/store.tsx`, `src/groups.ts`  | Crew data from `GET /v1/state`, scoping to one group, balances and new activity per group                              |
| `harness/`                        | The whole app against a mocked API (both the crew and the journal, several groups)                                     |
| `tools/shots.ts`                  | 390 × 844 and desktop screenshots in both themes into `design/shots/app/`, with an audit of overflow and touch targets |
| `tools/flows.ts`                  | The journal's flows clicked through on a phone-sized screen against the harness                                        |

### Routes

| Address                                                                                  | Screen                                                           |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `#/dzien`, `#/dzien/plan`                                                                | Dzień: one day, the calendar (from the date)                     |
| `#/dzien/zadania`, `#/dzien/nawyki`, `#/dzien/notatki`                                   | All to-dos, habits with their history, notes                     |
| `#/dzien/notatki/<id>`, `/nowa`, `/nowa/<date>`                                          | One note on the full screen, a new note                          |
| `#/ekipa`                                                                                | List of my groups with my balance in each and new activity       |
| `#/g/<group>` (`all` = whole crew)                                                       | Group: balance, who owes whom, expenses                          |
| `#/g/<group>/historia`, `/ekipa`, `/ekipa/<member>`, `/plan`                             | History and change log, members, a member's card, trip plan      |
| `#/gry`, `#/g/<group>/gry`, `/losowanie`, `/kasyno`, `/rakieta`, `/blackjack`, `/wyscig` | Games, always inside one group                                   |
| `#/ty`, `#/ty/statystyki`, `#/ty/treningi`, `#/ty/admin`                                 | Ty, statistics, workouts (Cognito group `workouts`), admin panel |

Old addresses keep working: `/dzien/#habits` (and every other old journal section), `/?next=/dzien/…` and
`#/admin` are rewritten to the new routes on load (`canonicalUrl()`, tested in `routes.test.ts`). The build
copies `index.html` to `dzien/index.html`, because the CloudFront function serves that file for `/dzien/*`,
and ships a `dzien/sw.js` that unregisters the old journal service worker.

### Offline

`/sw.js` (scope `/`) serves the app shell network-first with a cached fallback and caches `/assets/*` after
the first load. It never touches `/v1` or `/media`, so private data is not stored by the worker. Without a
network the app opens, the journal and crew show the last state held in memory and an offline bar.

## Local storage keys

| Key                   | Meaning                                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `orbit.session`       | Cognito tokens                                                                                                                                  |
| `orbit.theme`         | `light` or `dark`; absent means follow the system („Auto”)                                                                                      |
| `orbit.intro`         | `off` hides the intro                                                                                                                           |
| `orbit.sound`         | Game sounds on or off                                                                                                                           |
| `orbit.seen-comments` | When each discussion was last read                                                                                                              |
| `orbit.seen-groups`   | When each group was last opened (the „nowe” marker)                                                                                             |
| `orbit.last-group`    | Last group opened on this phone: on top of Ekipa, target of „+” without an open group, the group Gry opens (ignored if I am no longer a member) |
| `orbit.last-game`     | Last game per group, for „Zagraj dalej” in Gry                                                                                                  |

`orbit.section` and `orbit.no-ledger` from the two-app era are removed on start.
