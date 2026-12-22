# Journal (Dzień)

The private day journal, the Dzień tab of the app (`#/dzien`). Every account has one; nobody else can read it.

## Layout

```
backend/src/journal/     common (router, dynamo, errors, zod), domains, models, index.ts, claims.ts
app/src/day/             data (provider, client, write queue, removals), features (pure logic: day agenda, tasks,
                         notes, habits, calendar, workouts), screens: DayScreen, Habits, Todos, Notes, NoteScreen,
                         Calendar, Palette, Reviews (stats, workouts), sheets: AddSheet (what to add), TaskSheet,
                         HabitSheet, GoalSheet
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
- Dzień is one screen with named sections: the date (opens the month), the habit orbit, a week strip that changes the
  day with one tap, then Nawyki, Zadania and Notatki, and below them events and the week's goals when there are any.
  Design and reasons: `design/day.md`.
- One rule for every row: the circle or square ticks, the rest of the row opens editing. Editing always shows Usuń.
- „+” asks what to add (task, habit, note, event, goal); on a screen of one kind it adds that kind. Nothing is guessed
  from the text. ⌘K or the magnifier opens the palette (jump anywhere, including a crew group, search to-dos, events
  and notes, add a to-do or note).
- `#/dzien/plan` is the month with the selected week under it (and the hour grid on desktop), `#/dzien/zadania` all
  to-dos (today, planned, without a date, recently done), `#/dzien/nawyki` the habits with their history,
  `#/dzien/notatki` the notes. A note has its own address (`#/dzien/notatki/<id>`, `/nowa`, `/nowa/<date>`), so the
  back gesture closes it.
- Notes save themselves (`features/notes/noteSaver.ts`): after a pause in typing, on leaving and when the app goes to the
  background. A failed save is shown and the text is kept until it goes through or the app is closed.
- Deleting hides the item at once and sends `DELETE` after 8 seconds or when the app goes to the background
  (`data/removals.ts`), so „Cofnij” restores the very same item. Writes to one item go out in order
  (`data/writeQueue.ts`), and a refresh never overwrites a write that is still on its way.
- Closing a repeating to-do creates the next one under an id derived from the closed one; reopening it takes an untouched
  next one back (`FollowUpTodoMapper`).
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
npm run shots      # screenshots of every screen into ../design/shots/app/ (-- dzien for some of them)
npm run flows      # adding, ticking, editing, deleting and undoing in a phone-sized browser
```

## Open questions

- Admins can reset passwords in the app, so an admin could sign in as someone and read their journal.
