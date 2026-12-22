# Migration from Rozlicz and Odhacz

A one-off move of the old apps' data into Orbit: the crew ledger from Rozlicz and every private journal
from Odhacz. The tool lives in `backend/src/migration/` and runs with `npm --prefix backend run migrate`.

## What moves where

| From                                                       | To                           | Notes                                                                                                                       |
| ---------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `rozlicz-ledger`, `GROUP#main`                             | `orbit-data`, `GROUP#main`   | members, groups, expenses, payments, comments, trips, log, chips, rounds, bets, spins, races, rocket runs, blackjack, wheel |
| `odhacz-journal`, `U#<old sub>`                            | `orbit-data`, `U#<new sub>`  | to-dos, habits, habit log, notes, goals, events, workouts; each journal only into its owner's partition                     |
| `rozlicz-media-…`, `media/<id>/…`, `media/receipts/<id>/…` | `orbit-media-…`, same layout | avatars, receipts and transfer proofs, copied with content type and cache headers                                           |

Not copied: live presence and WebSocket connections (`PRES#`, `WS#`, `WSC#`) and anything with `expiresAt`.

Every old Cognito `sub` is replaced by the new one everywhere it appears: keys (`MEMBER#`, `CHIPS#<scope>#<id>`,
`BET#…#<id>`), fields (`payerId`, `shares`, `fromId`/`toId`, `memberIds`, `createdBy`, `actorId`, `authorId`,
`disputes`, game seats and results, wheel participants), photo and receipt keys, and the media object keys themselves.
Old member ids that never had a Cognito account stay as they are.

The names of the old and new tables, pools and buckets are in `backend/migration.config.local.json` (gitignored, like
the accounts file). Copy `backend/migration.config.example.json` and fill in the pool ids and the account id in the
bucket names; `--config <file>` picks another file. A checkout that still has the old, formerly tracked
`backend/migration.config.json` keeps working: the tool falls back to it when there is no `.local` file. The Odhacz
`prod` workspace uses the table `odhacz-journal` (there is no `odhacz-prod`); the `local` workspace's table is left
alone.

## Safety

- **Dry run by default.** `plan` and `accounts` only read: DynamoDB `Scan`/`Query`, S3 `ListObjectsV2`, Cognito
  `ListUsers`. They print counts and hashes per prefix, never the contents of a record. E-mail logins are masked.
- **Sources are read-only in code.** Every write goes through a guard that throws on the old tables and the old bucket.
- **Only empty keys.** Items are written with `attribute_not_exists(PK) AND attribute_not_exists(SK)`, objects with
  `If-None-Match: *`. Nothing in Orbit is overwritten. A key taken in the meantime stops the run.
- **The plan is pinned.** `apply` reads everything again and refuses if the fingerprint differs from the saved plan
  (someone added an expense, a new account appeared, the accounts file changed).
- **Manifest.** Every item and object written is appended to `backend/migration-runs/<time>/manifest.jsonl` (with a
  hash) the moment it is written, so even a run that stopped half way can be undone.
- **Verification.** After writing, `apply` reads the target back and compares counts and hashes per group with the
  plan, checks the size and ETag of every object, and checks that `GROUP#main` holds only ledger kinds and `U#` only
  journal kinds.
- **Undo** deletes only what the manifest lists, only in the new table and bucket, and by default only entries that
  are still exactly as written (someone changed them in Orbit since → kept, unless `--include-modified`).

Blocking problems (apply refuses): an account missing in the new pool, an e-mail login with no mapping, an unknown
sort key prefix or `kind`, a partition of the wrong shape in either table, an unknown media key, a key already taken
in the target, two source items landing on one key, a record still pointing at an old account after rewriting.

## Accounts

The tool maps accounts by login: old Rozlicz login → the same login in `orbit-users`. Odhacz signs in with an e-mail,
so its accounts need a line in `backend/migration.accounts.local.json` (gitignored; see
`migration.accounts.example.json`):

```json
{
  "ledger": {},
  "journal": {
    "<odhacz e-mail>": "<orbit login>"
  }
}
```

- A key can be the old login, the e-mail or the old `sub`.
- `null` for a ledger account keeps its old id (the member stays in the ledger, nobody can sign in as them); `null`
  for a journal leaves that journal out.
- Several old journals may go into one account only if each is named in the file; a same-day key (`LOG#<date>`,
  `WORKOUT#<date>`) in two of them blocks the plan. With today's data even all three would fit without a clash.
- The `lukasz` profile written by `add-user` stays as it is; the old profile's name and photo are not copied over it
  (the photo file is copied, so it can be set again in the app).

`npm --prefix backend run migrate -- accounts` prints who has to be created, with the command for each. Create them
with **`--journal-only`**: the migration writes their crew profile itself (with the old photo and join date), and a
profile written by `add-user` would collide.

```bash
npm run add-user -- <login> "<Name>" --journal-only
```

## Steps

0. Merge the branch into `main` (the approval action runs from `main` with a clean tree) and
   `npm ci` in the root.
1. Tell the crew to stop using Rozlicz and Odhacz for the evening. Anything they add after the plan makes `apply`
   refuse (good); anything added after `apply` stays only in the old apps.
2. `npm --prefix backend run migrate -- accounts`, create the missing accounts with
   `npm run add-user -- … --journal-only`, write `backend/migration.accounts.local.json` for the Odhacz e-mails.
3. `npm --prefix backend run migrate -- plan` until it ends with `ready: fingerprint …`. Read the counts: "to write"
   should equal "source" minus the skipped lines and the kept `lukasz` profile.
   `plan --assume-accounts` gives the same report before the accounts exist, with placeholders; such a plan cannot be
   applied.
4. Apply by hand, or through the owner's approval tool (below):

   ```bash
   cd backend
   npm run migrate -- plan --out /tmp/orbit-migration-plan.json
   npm run migrate -- apply --plan /tmp/orbit-migration-plan.json --confirm orbit-data
   ```

   It ends with `verification OK` and `APPLY OK`.

5. `npm run migrate -- verify` again whenever you like (it uses the latest run).
6. Sign in to Orbit as a few people, check the board, a group, a receipt photo, the chips and one journal.
7. Leave the old stacks running for a while. Removing them is a separate decision.

## Undo

```bash
cd backend
npm run migrate -- undo                                    # dry run: what would go, what changed since
npm run migrate -- undo --out /tmp/orbit-undo.json
npm run migrate -- undo --plan /tmp/orbit-undo.json --confirm orbit-data
```

`--manifest <dir>` picks a run other than the latest. The undo plan pins the manifest's hash.

## Through an approval tool

The owner runs the migration through Sentinel, a private assistant outside this repository, as two approval actions.
Any tool can do the same, as long as it keeps the two phases apart:

- **migrate**: preparation runs `migrate -- plan --out {plan}` (reads only; exit 1 when anything blocks, so nothing
  is offered for approval). After approval: `migrate -- apply --plan {plan} --confirm orbit-data`.
- **undo**: preparation `migrate -- undo --out {plan}` (dry run), after approval
  `migrate -- undo --plan {plan} --confirm orbit-data`.

Both run in the owner's checkout on a clean `main`, without `--config`, so they read
`backend/migration.config.local.json` (or the old `backend/migration.config.json`, see above). They pin
`backend/migration.accounts.local.json`, so a changed mapping needs a new request. Before pulling the commit that
stopped tracking `backend/migration.config.json`, keep a copy of it as `backend/migration.config.local.json`: git
removes the tracked file on pull.

## Tests

`npm --prefix backend test` covers the migration against an in-memory AWS: id rewriting in every record kind, dry run
writing nothing, collisions and unknown types, a key taken during apply, a source changed after the plan, undo keeping
changed and pre-existing entries, the read-only guard, the CLI end to end without record contents in the output, and
journal isolation (`isolation.test.ts`: each journal only under its owner's new partition, nothing private in
`GROUP#main`, no journal of one person in another's partition).
