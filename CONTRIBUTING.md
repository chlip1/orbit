# Contributing to Orbit

Thank you for taking the time. This guide is the way from an idea to a change on `main`: the setup, the layout, the
conventions, the tests and what a pull request needs. The same rules, written for AI assistants, are in
[AGENTS.md](AGENTS.md). Everybody taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

- [Ways to help](#ways-to-help)
- [Setup](#setup)
- [The repository](#the-repository)
- [Conventions](#conventions)
- [Tests](#tests)
- [Commits](#commits)
- [Pull requests and CI](#pull-requests-and-ci)

## Ways to help

- **Report a bug** with the [bug form](https://github.com/chlip1/orbit/issues/new?template=bug_report.yml).
- **Suggest a feature** with the [feature form](https://github.com/chlip1/orbit/issues/new?template=feature_request.yml).
- **Send a pull request.** For anything larger than a fix, open an issue first, so we agree on the approach before
  you spend the time.

Vulnerabilities do not go to issues: follow the [security policy](SECURITY.md).

## Setup

You need **Node.js 22** (the version in `.nvmrc`, the same as the Lambda runtime). Nothing else is needed for the
checks: the tests and the smoke test use in-memory stand-ins for AWS.

```bash
git clone git@github.com:chlip1/orbit.git && cd orbit
npm ci
npm run check
npm run build && npm run smoke
```

To see the app without AWS, build the harness and open it at 390 × 844:

```bash
npm run harness
npx vite preview app --outDir dist-harness      # then /app.html#/dzien, /app.html?theme=dark#/g/b-narty
npm run shots                                    # every screen, both themes, into design/shots/app/
```

The harness options (`?mode=empty`, `?mode=noprofile`, `?admin=1`, `?mode=loading`, `?intro=1`) are in the
[development](docs/development.md#looking-at-screens-without-aws). To work against the real stack, `npm run env` writes `.env.local` from the OpenTofu
outputs and `npm run dev -w @orbit/app` proxies `/v1` to it; that needs the owner's AWS profile.

Work in a separate git worktree when another branch is open:

```bash
git worktree add ../orbit-my-change -b feat/my-change
```

## The repository

| Folder            | What it is                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `shared/protocol` | the API contract, types only, used by both sides ([API contract](docs/api.md))           |
| `backend`         | the one Lambda: ledger, games, journal module, migration; build and smoke scripts        |
| `app`             | the one app (React 19, Vite, plain CSS), its harness with a mocked API, screenshot tools |
| `infra`           | the whole AWS stack in OpenTofu, and `add-user.ts`                                       |
| `scripts`         | `.env.local` from the stack outputs, publishing the app                                  |
| `design`          | the design exploration, the chosen direction „Orbita” and the screenshots                |
| `docs`            | the guides, listed in [docs/README.md](docs/README.md)                                   |

Every command and how the workspaces fit together: [development](docs/development.md).

## Conventions

**Language.** Code, names, comments, tests, logs, commit messages and the docs are English. Everything a user reads in
the app is Polish.

**Code.**

- TypeScript in strict mode everywhere; scripts run with `tsx`. JavaScript only where it has to be
  ([why](docs/development.md#typescript-everywhere-with-three-exceptions)).
- A shape that crosses the API goes to `shared/protocol`, and its check to `backend/src/contract.ts`
  ([changing the contract](docs/api.md#changing-the-contract)).
- The product name and every storage key live in `app/src/brand.ts`; resource names come from `var.service_name`.
- No comments in new code that repeat it; a needed one is JSDoc above a declaration.
- One look: every colour, size and duration comes from `app/src/design/tokens.css`, icons from
  `app/src/design/Icon.tsx`, no emoji in the UI, touch targets of at least 44 px.
- Formatting is Prettier's (`npm run format`), linting is ESLint's (`npm run lint:fix`).

**Privacy.** The actor is the token's `sub`, never a field of the body. Journal code reads and writes only `U#<sub>`.
Groups are private: the server filters with `visibleTo()`, the app scopes with `scopeSnapshot()`, also for the admin.
A change here comes with a test ([security](SECURITY.md#what-is-protected-and-how)).

**Never commit** passwords, `*.local.*` files, `secrets.auto.tfvars`, the OpenTofu state, `.env.local`, real
expenses, real journal entries or screenshots of the real app ([where secrets live](docs/deploy.md#secrets)).

## Tests

| Command                              | What it checks                                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `npm run check`                      | typecheck (with the API contract), lint, formatting and the unit tests                  |
| `npm run build`                      | the Lambda bundle and the app                                                           |
| `npm run smoke`                      | the built Lambda against an in-memory table                                             |
| `npm run shots`                      | every screen in both themes, with an audit of overflow and touch targets in `audit.txt` |
| `npm run commitlint`                 | the messages of your commits since `origin/main`                                        |
| `tofu -chdir=infra validate`, `plan` | the stack; `plan` needs the owner's AWS profile, `apply` is never yours to run          |

Extend the test that guards what you touched: `isolation.test.ts` for a journal route, `groups.test.ts` and
`groups.ui.test.tsx` for a crew screen or field, `routes.test.ts` for an address. Look at every changed screen at
390 × 844 in both themes, and on a real iPhone when the shell, the keypad or safe areas changed.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org), in English and in the imperative. They land
on `main` one by one, and the [version and the changelog](docs/releasing.md) are made from them, so write `feat` and
`fix` for the person reading the changelog.

| Type                                                        | For                                           | Version |
| ----------------------------------------------------------- | --------------------------------------------- | ------- |
| `feat`                                                      | something new for the user                    | minor   |
| `fix`, `perf`                                               | a repair, something faster                    | patch   |
| `feat!`, `fix!` or a `BREAKING CHANGE:` footer              | somebody has to do something after the update | major   |
| `docs`, `refactor`, `test`, `build`, `ci`, `chore`, `style` | everything else                               | none    |

Examples: `feat: remember the last group on the crew tab`, `fix(journal): keep a repeating to-do on its weekday`. A
scope is optional; the header is at most 100 characters.

## Pull requests and CI

1. Branch off `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`.
2. Make the change with its tests and, where behaviour changes, its guide in `docs/`.
3. Run what CI runs: `npm run check && npm run build && npm run smoke && npm run commitlint`.
4. Open the pull request and fill in its template. While it is a draft, CI does not run.

[CI](.github/workflows/ci.yml) runs one Linux job: commit messages, typecheck, lint, formatting, tests, the build, the
smoke test and OpenTofu validation without state. It has no AWS credentials and deploys nothing. Pull requests are
merged by rebasing, so keep the commits clean. Deploying is the owner's step ([deploy](docs/deploy.md)).
