## What and why

<!-- What changes for the people using Orbit or in the code, and the reason. Link the issue: "Closes #123". -->

## How it was checked

<!-- The commands you ran, the screens you looked at (npm run shots, both themes), a real iPhone if the shell changed. -->

## Type

- [ ] `feat`: something new for the user
- [ ] `fix` or `perf`: a repair, something faster
- [ ] Breaking: somebody has to do something after the update (`!` or a `BREAKING CHANGE:` footer says what)
- [ ] `docs`, `refactor`, `test`, `build`, `ci`, `chore` or `style`: nothing a user notices

## Checklist

- [ ] `npm run check`, `npm run build` and `npm run smoke` pass
- [ ] An API change goes through `shared/protocol`, and `backend/src/contract.ts` still holds
- [ ] A new journal route extends `isolation.test.ts`; a new crew screen or field extends `groups.test.ts` and
      `groups.ui.test.tsx`
- [ ] Changed screens checked at 390 × 844 in both themes (`npm run shots`), screenshots with made-up data only
- [ ] User-facing copy in Polish, everything else in English
- [ ] `infra/` changed: `tofu plan` is attached or described, and nothing was applied from this branch
- [ ] No secrets, passwords, `*.local.*` files, real expenses or journal entries
- [ ] Commits follow [Conventional Commits](https://github.com/chlip1/orbit/blob/main/CONTRIBUTING.md#commits)
