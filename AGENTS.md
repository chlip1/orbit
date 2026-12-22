# AGENTS.md

Orbit: one installable app (`app/`) with three tabs, Dzień (private journal), Ekipa (shared expenses in separate groups,
each with its own games) and Ty, one Lambda (`backend/`), the API contract shared by both (`shared/protocol`), one
OpenTofu stack (`infra/`). npm workspaces, one lockfile. Start with [README.md](README.md), then
[docs/architecture.md](docs/architecture.md), [docs/api.md](docs/api.md) and [docs/development.md](docs/development.md).
Contributors follow [CONTRIBUTING.md](CONTRIBUTING.md); the same rules apply to you.

## Rules

- English everywhere except user-facing copy, which is Polish.
- The product name and every storage key live in `app/src/brand.ts`. Resource names come from
  `var.service_name` (`orbit`). Do not hard-code either anywhere else.
- Zero comments in new code.
- A shape that crosses the API lives in `shared/protocol`; the backend checks its zod schemas against it in
  `backend/src/contract.ts`. Change both together and keep `npm run typecheck` green.
- TypeScript everywhere, scripts run with `tsx`. Only `app/public/sw.js`, `infra/spa-router.js`, the design archive's
  tools and tool configs are JavaScript; do not reformat `app/public/`.
- Commits follow Conventional Commits in English (`feat:`, `fix:`, `docs:` …); release-please makes the changelog from
  them. No `Co-Authored-By` lines.
- Never commit `*.local.*`, `secrets.auto.tfvars`, the OpenTofu state, `.env.local` or real data, not in screenshots
  either.
- The actor comes from the token's `sub`, never from the request body.
- Journal code reads and writes only under `U#<sub>`; keep `isolation.test.ts` passing and extend it
  for every new journal route.
- Groups are private: the server filters with `visibleTo()`, the client scopes with `scopeSnapshot()`.
  Never show data of a group the person is not in, not even to the admin (an admin who adds themselves to a group
  is a member, and the group's history shows it).
- An admin can reset any password and so enter any account, journal included ([SECURITY.md](SECURITY.md)). Keep that
  visible: a reset signs the person out and writes `member.password-reset` to the crew history. Extend `groups.test.ts`
  and `groups.ui.test.tsx` for every new crew screen or field.
- Statistics stay client-side while the whole crew fits in one `GET /state`.
- One look: every colour, size and duration comes from `app/src/design/tokens.css` (dark, light, auto).
  No emoji in the UI, icons from `app/src/design/Icon.tsx`. `tokens.test.ts` guards contrast (4.5:1).
- Touch targets at least 44 px, `prefers-reduced-motion` respected, safe areas through the tokens.
- Look at every changed screen at 390 × 844 in both themes (`npm run shots`, files in
  `design/shots/app/`, audit in `audit.txt`) before calling a change done; desktop second.
- Do not push, publish, `tofu apply` or `tofu destroy` without being asked. `tofu plan` is fine.

## Commands

```bash
npm ci
npm run check          # typecheck (with the API contract), lint, format check, tests
npm run build
npm run smoke
npm run shots          # harness + screenshots of every screen, both themes
npm run flows          # the journal's flows in a phone-sized browser
npm run commitlint
tofu -chdir=infra validate && tofu -chdir=infra plan
```

Deploying is the owner's step, never yours: [docs/deploy.md](docs/deploy.md).
