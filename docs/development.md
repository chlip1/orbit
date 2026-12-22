# Development

How the repository is put together, what every command does and where each kind of code lives. The rules for a change
are in [CONTRIBUTING.md](../CONTRIBUTING.md); the AWS side is in [architecture](architecture.md).

## Workspaces

One `npm ci` in the root installs everything into one `node_modules/` with one `package-lock.json`.

| Workspace         | Package           | What it is                                                                |
| ----------------- | ----------------- | ------------------------------------------------------------------------- |
| `shared/protocol` | `@orbit/protocol` | The API contract: types only, no runtime code ([API contract](api.md))    |
| `backend`         | `@orbit/backend`  | The one Lambda, its build, smoke test and the data migration              |
| `app`             | `@orbit/app`      | The one app, its harness with a mocked API, the screenshot and icon tools |

`infra/` (OpenTofu) and `scripts/` are not packages; their TypeScript is checked by the root `tsconfig.json`. `design/`
keeps its own `package.json` and is not a workspace: it is the archive of the design exploration and is left as it was.

Every `tsconfig.json` extends [`tsconfig.base.json`](../tsconfig.base.json) and adds only what its package needs (DOM
and JSX in the app, `noUncheckedIndexedAccess` in the backend).

## Commands

Run from the root.

| Command                                 | What it does                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm ci`                                | installs every workspace                                                                          |
| `npm run check`                         | typecheck, lint, format check and unit tests: what CI runs before the build                       |
| `npm run typecheck`                     | `tsc` in every workspace, then the root scripts and `infra/add-user.ts`                           |
| `npm run lint`, `lint:fix`              | ESLint over the whole repository                                                                  |
| `npm run format`, `format:check`        | Prettier                                                                                          |
| `npm test`                              | Vitest in every workspace                                                                         |
| `npm run build`                         | the Lambda bundle (`backend/dist/handler.mjs`), then the app (`app/dist/`)                        |
| `npm run smoke`                         | the built Lambda against an in-memory table, without AWS                                          |
| `npm run harness`                       | the app against a mocked API in `app/dist-harness/`                                               |
| `npm run shots`                         | the harness, then every screen at 390 × 844 and on desktop, both themes, into `design/shots/app/` |
| `npm run flows`                         | the harness, then the journal's flows clicked through on a phone-sized screen                     |
| `npm run commitlint`                    | the messages of your commits since `origin/main`                                                  |
| `npm run env`                           | `.env.local` from the OpenTofu outputs (reads the local state, writes nothing to AWS)             |
| `npm run add-user -- …`                 | a Cognito account and its crew profile ([deploy](deploy.md#accounts))                             |
| `npm run reset-password -- …`           | a temporary password, signed out everywhere, logged ([deploy](deploy.md#accounts))                |
| `npm run deploy:web`                    | uploads `app/dist/` to S3 and invalidates CloudFront ([deploy](deploy.md))                        |
| `npm --prefix backend run migrate -- …` | the one-off data migration ([migration](migration.md))                                            |

`npm --prefix backend run build` and `npm --prefix backend run migrate` keep working as before, because the owner's
deployment and migration steps call them in exactly this form ([deploy](deploy.md#routine-deployment)).

## Looking at screens without AWS

Build the harness and serve it, then open `app.html` at 390 × 844:

```bash
npm run harness
npx vite preview app --outDir dist-harness
```

| Address                          | Shows                            |
| -------------------------------- | -------------------------------- |
| `app.html#/dzien`                | the journal                      |
| `app.html?theme=dark#/g/b-narty` | a group, in the dark theme       |
| `app.html?mode=noprofile#/ekipa` | an account with the journal only |
| `app.html?mode=empty`            | an account with no data          |
| `app.html?mode=loading`          | the loading state                |
| `app.html?intro=1`               | the intro                        |
| `app.html?savefail=1#/dzien`     | journal writes that fail         |
| `app.html?admin=1#/ty/admin`     | the admin panel                  |

Against the real stack, `npm run env` writes `.env.local` from the OpenTofu outputs and `npm run dev -w @orbit/app`
(port 5173) proxies `/v1` to it; that needs the owner's AWS profile.

## TypeScript everywhere, with three exceptions

Every script is TypeScript and runs with [tsx](https://tsx.is), so it is typechecked like the rest:
`backend/scripts/{build,smoke,migrate}.ts`, `scripts/{copy-env,publish}.ts`, `infra/add-user.ts` and
`app/tools/{shots,icons}.ts`. What stays JavaScript has to:

| File                  | Why it is JavaScript                                                                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/public/sw.js`    | The service worker is copied byte for byte to the root of the site. Any change to it makes every installed app reinstall its worker, so it is not compiled and not reformatted.                                                   |
| `infra/spa-router.js` | A CloudFront Function: OpenTofu uploads the file as it is (`file()` in `infra/hosting.tf`) and the `cloudfront-js-2.0` runtime runs JavaScript only, with a global `handler`. `backend/src/spaRouter.test.ts` runs the same file. |
| `design/tools/*.mjs`  | Screenshot tools of the design archive, outside the workspaces.                                                                                                                                                                   |

Configuration files that tools read as modules (`eslint.config.js`, `commitlint.config.js`) are JavaScript as well.

## The API contract

The request and response shapes live once, in `shared/protocol`. The app imports them (`app/src/model.ts`,
`app/src/api.ts`, `app/src/day/data/types.ts` re-export them under their old names); the backend checks its zod
schemas against them in `backend/src/contract.ts`. Changing a field on one side fails `npm run typecheck` on the
other. How to change the contract: [API contract](api.md#changing-the-contract).

## Lint and formatting

- [ESLint](../eslint.config.js): the recommended rules of ESLint and typescript-eslint, `import type` for types, and
  the React hooks rules in the app. Warnings do not fail CI; errors do.
- [Prettier](../.prettierrc): 120 characters, double quotes, `x => x`. [`.editorconfig`](../.editorconfig) gives editors
  the same basics.
- `app/src/`, `app/harness/` and `app/tools/` are not formatted yet, so the open design branch rebases cleanly. Once it
  is on `main`, one `style:` commit runs `npm run format` and removes them from [`.prettierignore`](../.prettierignore)
  ([releasing](releasing.md#after-the-design-branch-lands)).

## Tests

| Where                                   | What it covers                                                                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `backend/src/*.test.ts`                 | the ledger model, group privacy (`visibleTo`), the state, the CloudFront router                    |
| `backend/src/journal/isolation.test.ts` | no journal route reads or writes outside `U#<caller>`                                              |
| `backend/src/migration/*.test.ts`       | the migration against an in-memory AWS                                                             |
| `app/src/**/*.test.ts(x)`               | routes, groups and their privacy in the UI, balances, the keypad, contrast of the tokens           |
| `npm run smoke`                         | the built bundle answers health, 401, 404, validation and the workout gate                         |
| `npm run shots`                         | every screen renders without errors; `design/shots/app/audit.txt` lists overflow and small targets |
| `npm run flows`                         | adding, ticking, editing, deleting and undoing habits, tasks and notes in a browser                |

`npm run shots` and `npm run flows` need a Playwright browser once: `npx playwright install chromium`. They are not in
CI; run them after a change to a screen and look at the pictures.
