# Journal (Dzień)

The private day journal, the Dzień tab of the app (`#/dzien`). Every account has one; nobody else can read it.

## Layout

```
backend/src/journal/     common (router, dynamo, errors, zod), domains, models, index.ts, claims.ts
app/src/day/             data (provider, client), features (pure logic: capture parser, day agenda, habits,
                         calendar, workouts), screens: DayScreen (today), DayList, QuickAdd, AddSheet, Calendar,
                         Habits, Todos, Notes, Goals, Palette, Reviews (stats, workouts)
app/public/sw.js         the app's service worker, scope /
```

## Backend

- `handler()` checks `isJournalRequest()` first: if the first path segment after `/v1` is one of
  `me, todos, habits, notes, goals, events, workouts`, the request goes to `journalHandler()`, otherwise
  to the ledger router. The two sets do not overlap.
- Errors are `{ errorMessage }` in the journal and `{ error }` in the ledger.
- Every repository is built from the token's `sub` and writes under `U#<sub>` in `orbit-data`.
  `src/journal/isolation.test.ts` runs every route through the real handler against an in-memory table
  seeded with another account's journal and the crew's data, and checks that only `U#<caller>` is ever
  touched, that foreign ids answer 404 and that ids or keys smuggled in a body are ignored.
- Features come from the `cognito:groups` claim: group `workouts` → `features: ["workouts"]` from
  `GET /me` and access to `/workouts`.
- An account without a crew profile („journal only”) gets `403 no_profile` from `GET /state` and sees
  only the journal.

## Frontend

- One sign-in and one session for the whole app; the journal provider and the crew store mount together.
- Dzień opens by default on one screen, no segments: the date (the only way into the calendar; swipe the header to
  change the day), one sentence and the habit orbit, the „Co dodać?” field, „Teraz / Dalej”, habit tiles, the day
  plan as one list (events on a time axis with a „now” line, to-dos without a time below), the week's goals when there
  are any, and „Więcej” (notes, all to-dos, habits, search). Design and tap counts: `design/day.md`.
- „Co dodać?” reads one Polish sentence (`features/capture/parseCapture.ts`): „jutro 9 spotkanie z Elą” is an event,
  „kupić mleko” a to-do, „codziennie medytacja” a habit, „notatka: …”, „cel: …” say the kind outright. A live preview
  shows what was understood; one tap gives a recognised date, time or rhythm back to the title or changes the kind.
  „+” on the tab bar opens the same field in a sheet. ⌘K opens the palette (jump anywhere, including a crew group,
  search to-dos, events and notes, add a to-do or note).
- `#/dzien/plan` is the month with the selected week under it (and the hour grid on desktop), `#/dzien/notatki` the
  notes, `#/dzien/zadania` all to-dos (backlog, later, stale), `#/dzien/nawyki` habit management and history.
- Statistics and workouts live under Ty (`#/ty/statystyki`, `#/ty/treningi`); workouts only for the Cognito
  group `workouts` (feature from `GET /me`).
- Journal-only accounts see the whole journal; Ekipa (and with it the games) says „Nie jesteś w żadnej grupie”.
- Old addresses (`/dzien/#habits` and the rest) redirect to the new routes, see `docs/architecture.md`.

## Commands

```bash
cd app
npm run dev        # http://localhost:5173/#/dzien, proxies /v1 to VITE_DEV_ORIGIN
npm run typecheck
npm test
npm run harness    # dist-harness/app.html#/dzien, ?theme=dark, ?mode=empty|noprofile|loading|offline, ?admin=1
npm run shots      # screenshots of every screen into ../design/shots/app/
```

## Open questions

- Admins can reset passwords in the app, so an admin could sign in as someone and read their journal.
