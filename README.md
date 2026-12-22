<p align="center">
  <img src="design/brand/icon-orbita.svg" width="112" alt="Orbit logo: an amber planet with a ring" />
</p>

<h1 align="center">Orbit</h1>

<p align="center">
  <b>Your day and the crew's shared bills, in one app with one sign-in.</b><br />
  <i>Twój dzień i wspólne rachunki ekipy w jednym miejscu.</i>
</p>

<p align="center">
  <a href="https://github.com/chlip1/orbit/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/chlip1/orbit/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <a href="docs/releasing.md"><img alt="Version" src="https://img.shields.io/badge/version-2.0.0-FFB547" /></a> <!-- x-release-please-version -->
  <img alt="Installable web app" src="https://img.shields.io/badge/PWA-phone%20first-0B0D13" />
  <img alt="React 19 and Vite" src="https://img.shields.io/badge/React%2019-Vite-61DAFB?logo=react&logoColor=white" />
  <img alt="AWS Lambda on Node 22" src="https://img.shields.io/badge/AWS%20Lambda-Node%2022-FF9900?logo=awslambda&logoColor=white" />
  <img alt="Infrastructure in OpenTofu" src="https://img.shields.io/badge/infra-OpenTofu-FFDA18?logo=opentofu&logoColor=black" />
  <img alt="Interface in Polish" src="https://img.shields.io/badge/UI-Polish-DC143C" />
  <a href="#licence"><img alt="Licence: AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-blue" /></a>
</p>

<p align="center">
  <a href="#what-it-is">What it is</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#groups-and-privacy">Groups and privacy</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="docs/README.md">Documentation</a>
</p>

<p align="center">
  <img src="design/shots/app/desktop-grupa-dark.png" width="860" alt="Orbit on a desktop: the ski trip group with the balance, who owes whom and the expenses" />
  <br />
  <sub>All data in the screenshots is made up: they come from the harness with a mocked API.</sub>
</p>

## What it is

Orbit is one installable app in Polish, made for a phone first, for a group of friends who share trips, flats and
evenings. It keeps two things in one place, behind one sign-in, and never mixes them:

- **a private day journal** for every account: habits, to-dos, the day plan, weekly goals, a calendar and notes,
- **shared expenses** of the crew, in separate groups, with receipts, disputes and confirmed payments, so a debt is
  always between two people and nobody has to keep a spreadsheet.

It runs at [orbit.chlipala.dev](https://orbit.chlipala.dev) on a small serverless AWS stack. Accounts are made by an
admin; there is no public sign-up.

## Features

| Tab       | What it does                                                                                                                                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dzień** | The private journal on one screen: the day orbit (habits as moons), one „Co dodać?” field that reads a Polish sentence („jutro 9 spotkanie z Elą”), now and next, habit tiles, and the day plan as one list of events and to-dos. The calendar opens from the date, notes, all to-dos and habit history sit under „Więcej”. |
| **Ekipa** | Shared expenses in separate groups („Cała ekipa”, a ski trip, a flat): my balance in each group, who owes whom, the expenses, comments, a change log and a trip plan.                                                                                                                                                       |
| **Gry**   | Wheel of fortune, roulette, rocket, blackjack and a race, played live on the group's chips. The wheel can decide who pays the bill.                                                                                                                                                                                         |
| **Ty**    | Profile and photo, statistics, workouts, theme (light, dark, auto), sounds, password, install on the home screen, and the admin panel.                                                                                                                                                                                      |

The contextual „+” adds what fits the tab: on Dzień the same „Co dodać?” field (it tells a to-do, event, habit, note or goal apart by itself), an expense with its own amount
keypad on Ekipa. The app works offline with the last state it saw, in both themes, at 390 × 844 first and on a desktop
second.

## Screenshots

<table>
  <tr>
    <td width="25%"><img src="design/shots/app/dzien-dark.png" alt="Dzień: the day orbit, the Co dodać field, the next event and today's habits" /></td>
    <td width="25%"><img src="design/shots/app/ekipa-grupy-light.png" alt="Ekipa: my groups with my balance in each" /></td>
    <td width="25%"><img src="design/shots/app/dodaj-wydatek-dark.png" alt="Adding an expense with the amount keypad" /></td>
    <td width="25%"><img src="design/shots/app/gry-dark.png" alt="Gry: the games of a group" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Dzień</sub></td>
    <td align="center"><sub>Ekipa</sub></td>
    <td align="center"><sub>A new expense</sub></td>
    <td align="center"><sub>Gry</sub></td>
  </tr>
</table>

Every screen in both themes is in [`design/shots/app/`](design/shots/app/), made by `npm run shots`.

## Quick start

You need Node.js 22 (`.nvmrc`). The checks and the harness need no AWS account.

```bash
npm ci
npm run check      # typecheck (with the API contract), lint, format check, unit tests
npm run build      # the Lambda bundle and the app
npm run smoke      # the built Lambda against an in-memory table
npm run shots      # the app against a mocked API, every screen in both themes
```

To look at a screen without AWS, run `npm run harness` and `npx vite preview app --outDir dist-harness`, then open
`app.html` at 390 × 844: `app.html#/dzien`, `app.html?theme=dark#/g/b-narty`, `app.html?mode=noprofile#/ekipa` (an
account with the journal only), `app.html?admin=1#/ty/admin`, `app.html?mode=loading`, `app.html?intro=1`.

Against the real stack, `npm run env` writes `.env.local` from the OpenTofu outputs and `npm run dev -w @orbit/app`
(port 5173) proxies `/v1` to it. Every command: [development](docs/development.md).

## Architecture

```mermaid
flowchart TB
  phone["Phone or browser<br/>installed app, service worker"]
  dns["orbit.chlipala.dev<br/>Cloudflare DNS"]
  cf["CloudFront<br/>orbit-spa-router function"]
  appBucket[("S3 orbit-app<br/>the app bundle")]
  mediaBucket[("S3 orbit-media<br/>photos and receipts")]
  http["HTTP API /v1<br/>Cognito JWT authorizer"]
  ws["WebSocket API<br/>live games"]
  cognito["Cognito orbit-users<br/>admin-only accounts"]
  lambda["Lambda orbit-api<br/>Node 22, arm64"]
  table[("DynamoDB orbit-data<br/>GROUP#main · U#&lt;sub&gt;")]

  phone --> dns --> cf
  phone -- sign-in --> cognito
  cf -- "/*" --> appBucket
  cf -- "/media/*" --> mediaBucket
  cf -- "/v1/*" --> http --> lambda
  phone <--> ws <--> lambda
  lambda --> table
  lambda -- presigned uploads --> mediaBucket
```

- **One origin, one bundle.** CloudFront serves the app, the media and the API; old `/dzien/*` addresses open the same
  app, which redirects them.
- **One Lambda.** The first path segment after `/v1` picks the journal router (`me, todos, habits, notes, goals, events,
workouts`) or the ledger and the games.
- **One table.** The crew under `GROUP#main`, every journal under `U#<sub>` of its owner, nothing shared between them.
- **One contract.** Request and response types live once in [`shared/protocol`](shared/protocol/src); the backend
  checks its zod schemas against them, so a change on one side fails the typecheck on the other
  ([API contract](docs/api.md)).

| Folder                                 | What it is                                                       | Stack                                    |
| -------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------- |
| [`app/`](app/)                         | the one app: Dzień, Ekipa, Gry, Ty; harness and screenshot tools | React 19, Vite, plain CSS, design tokens |
| [`backend/`](backend/)                 | the one Lambda: ledger, games, journal module, migration         | TypeScript, Node 22 arm64, DynamoDB, zod |
| [`shared/protocol/`](shared/protocol/) | the API contract shared by both                                  | TypeScript types                         |
| [`infra/`](infra/)                     | the whole AWS stack, the account script                          | OpenTofu                                 |
| [`scripts/`](scripts/)                 | `.env.local` from the stack, publishing the app                  | TypeScript (tsx)                         |
| [`design/`](design/README.md)          | the exploration, the direction „Orbita”, the screenshots         | HTML, CSS, PNG                           |
| [`docs/`](docs/README.md)              | the guides                                                       | Markdown                                 |

More in [architecture](docs/architecture.md).

## Groups and privacy

**The journal is private to its account.** Every journal call reads and writes only under `U#<sub>` of the signed-in
account, and `backend/src/journal/isolation.test.ts` proves it for every route. The admin is trusted: a password reset
lets them sign in as anyone, journal included, and that reset signs the person out and shows up in the crew history
([what the admin can do](SECURITY.md#what-the-admin-can-do)).

**A group is private to its members.** The server sends each person only their groups and only those groups'
expenses, payments, comments and log (`visibleTo()` in `backend/src/model.ts`). An admin sees the names and members of
all groups, to manage them, and their expenses only after adding themselves to a group, which its history shows. The
app does not widen it: a foreign group's address shows „Tej
grupy tu nie ma” (`scopeSnapshot()` in `app/src/groups.ts`). What the app protects and how: [security](SECURITY.md).

### Zasady zaufania

- Wydatek dodaje i zmienia tylko osoba, która zapłaciła. Zawsze z dowodem zakupu (zdjęcie w `media/receipts/<autor>/`). Backend sprawdza, że plik istnieje w S3 i należy do autora.
- Każdy, kto ma udział w wydatku, może go zakwestionować. Zakwestionowany wydatek nie liczy się do sald. Poprawka płatnika zdejmuje sprzeciwy.
- Spłata wpisana przez dłużnika czeka na potwierdzenie odbiorcy i do tego czasu nie zmienia sald. Spłata wpisana przez odbiorcę liczy się od razu.
- Potwierdzonej spłaty odbiorca nie może usunąć. Cofnąć ją może tylko dłużnik, bo to podnosi wyłącznie jego dług.
- Każda zmiana trafia do dziennika (`LOG#`), który API tylko dopisuje. W apce: Historia → Dziennik zmian.
- Kwoty są w całych groszach. Udziały muszą sumować się dokładnie do kwoty; pilnuje tego serwer.

### Grupy i długi

- Długi liczymy parami: każdy wisi temu, kto za niego zapłacił. Łączymy tylko w obrębie pary (A wisi B 50, B wisi A 20 → A wisi B 30). Dług nigdy nie przechodzi na trzecią osobę.
- Grupa (w kodzie i w bazie `basket`, bo `GROUP#` to klucz partycji całej ekipy) to osobne rozliczenie z własnym składem. Wydatki i spłaty w grupie dotyczą tylko jej członków, a długi i spłaty z różnych grup się nie mieszają. Bez grupy (`basketId: null`) to „Cała ekipa”.
- Prywatność pilnuje serwer: `GET /state` zwraca tylko grupy, do których należysz, i tylko ich wydatki, spłaty, komentarze i wpisy dziennika (`visibleTo` w `backend/src/model.ts`). Admin widzi nazwy i składy wszystkich grup, żeby nimi zarządzać. Wydatki grupy zobaczy dopiero, gdy dopisze się do jej składu, a to zostaje w historii grupy. Aplikacja tego nie poszerza: obca grupa pod swoim adresem pokazuje „Tej grupy tu nie ma” (`scopeSnapshot` w `app/src/groups.ts`).
- Grupy zakłada, zmienia i usuwa tylko admin.
- Z grupy nie da się usunąć osoby, która ma w niej wydatki lub spłaty, ani skasować grupy, która nie jest pusta.
- Dziennik dnia jest prywatny: każde zapytanie czyta i pisze wyłącznie pod `U#<sub>` z tokenu. Admin może zresetować komuś hasło i wtedy wejść na jego konto, także do dziennika. Reset wylogowuje tę osobę i widać go w historii ekipy ([SECURITY.md](SECURITY.md#what-the-admin-can-do)).

## Deployment

Orbit is deployed from the owner's machine with their AWS profile, never from CI:

1. `npm run check && npm run build && npm run smoke`.
2. `tofu -chdir=infra plan`, read the plan, `tofu -chdir=infra apply`.
3. `npm run env`, `npm run build`, `npm run deploy:web`.

The owner runs these steps through a private tool that shows the plan and waits for approval on a device; nothing in
this repository depends on it, and no password or key is ever pasted anywhere. The first deployment of a fresh stack,
the Cloudflare records and the first account are done by hand once: [deploy](docs/deploy.md). Accounts come from
`npm run add-user` or from Panel admina in the app; everyone sets their own password at the first sign-in.

## Status

- **Live** at [orbit.chlipala.dev](https://orbit.chlipala.dev) for one crew. `main` is version 2.0.0, the redesign that
  merged the ledger (formerly Rozlicz) and the journal (formerly Odhacz) into one app; their data moves over with a
  one-off, reversible [migration](docs/migration.md).
- **In progress:** design polish of the Dzień, Ekipa and Gry tabs.
- **Next:** the game states in the API contract, formatting the app with Prettier after the polish lands
  ([releasing](docs/releasing.md#after-the-design-branch-lands)).

Releases and the changelog come from the commit messages ([releasing](docs/releasing.md)); a release deploys nothing.

## Documentation

| Guide                                                                | What is in it                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------ |
| [Architecture](docs/architecture.md)                                 | AWS resources, request flow, data, groups, frontend, offline |
| [API contract](docs/api.md)                                          | every call and how backend and app share their types         |
| [Journal](docs/journal.md) · [Migration](docs/migration.md)          | the private journal; the move of the old data                |
| [Deploy](docs/deploy.md) · [Releases and CI](docs/releasing.md)      | shipping, accounts, secrets; versions, CI, GitHub settings   |
| [Development](docs/development.md) · [Contributing](CONTRIBUTING.md) | workspaces and commands; conventions, tests, commits         |
| [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)      | reporting and what is protected; how we treat each other     |
| [Design](design/README.md) · [AGENTS.md](AGENTS.md)                  | the „Orbita” direction; rules for AI assistants              |

## Licence

Orbit is licensed under the [GNU Affero General Public License v3.0 or later](LICENSE). If you run a modified version as a network service, you must offer its source to the users of that service. Copyright 2026 Łukasz Chlipała.

---

<p align="center">© Łukasz Chlipała · Orbit</p>
