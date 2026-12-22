# Releases and CI

## Versions

Orbit has one version, in the root `package.json` (mirrored in `.release-please-manifest.json`), following
[Semantic Versioning](https://semver.org). The workspaces are private and have none. 2.0.0 is the redesign that merged
the ledger and the journal into one app.

A release is a tag `vX.Y.Z`, a GitHub release and an entry in `CHANGELOG.md`. It marks the history and nothing more:
**a release deploys nothing.** Deploying stays a separate, approved step ([deploy](deploy.md)).

## Making a release

1. [`release-please.yml`](../.github/workflows/release-please.yml) reads the commits on `main` after every push and
   keeps one open pull request, `chore(release): vX.Y.Z`. `feat` raises the minor version, `fix` and `perf` the patch, a
   breaking change the major.
2. Read the changelog in it. A wrong entry comes from a commit message; to correct it, edit `CHANGELOG.md` on that
   branch and the pull request's description right before merging.
3. Merge it when you want the release. That creates the tag and the GitHub release.

The changelog starts after the 2.0.0 commit (`bootstrap-sha` in
[`release-please-config.json`](../release-please-config.json)), so the first release pull request lists only what came
after the redesign. To force a version, add the footer `Release-As: 2.1.0` to a commit.

## CI

[`ci.yml`](../.github/workflows/ci.yml) runs one Linux job on pull requests that are not drafts, on `main` and by hand.

| Step                   | What                                                                           |
| ---------------------- | ------------------------------------------------------------------------------ |
| Commit messages        | commitlint over the commits of the pull request                                |
| `npm run typecheck`    | every workspace, the scripts and `infra/add-user.ts`, the API contract         |
| `npm run lint`         | ESLint                                                                         |
| `npm run format:check` | Prettier                                                                       |
| `npm test`             | Vitest in backend and app                                                      |
| `npm run build`        | the Lambda bundle and the app                                                  |
| `npm run smoke`        | the built Lambda against an in-memory table                                    |
| OpenTofu               | `tofu fmt -check`, `init -backend=false`, `validate`: no state, no AWS account |

Nothing in CI has AWS credentials, and nothing deploys. Screenshots (`npm run shots`) and the check on a real iPhone
stay manual.

[Dependabot](../.github/dependabot.yml) opens grouped pull requests once a month (npm, with the AWS SDK in its own
group, and GitHub Actions); security updates come at once.

## GitHub settings

Set by the owner once; nothing in the repository can do it.

1. **A token for the release pull request.** GitHub → Settings (of your account) → Developer settings → Personal access
   tokens → Fine-grained tokens → Generate: only the repository `orbit`; permissions Contents, Issues and Pull requests
   read and write. Then in the repository: Settings → Secrets and variables → Actions → New repository secret,
   name `RELEASE_PLEASE_TOKEN`. Without it, turn on Settings → Actions → General → “Allow GitHub Actions to create and
   approve pull requests”; the release pull request then gets no CI run until you close and reopen it.
2. **Merging.** Settings → General → Pull Requests: only “Allow rebase merging”, so every checked commit message lands
   on `main` as it is. Also “Automatically delete head branches”.
3. **Protection of `main`.** Settings → Rules → Rulesets → New branch ruleset, target `main`: require a pull request,
   require the status check `check`, block force pushes and deletion. No required approvals: nobody can approve their
   own pull request. In a private repository rulesets need a paid plan; without one, keep to pull requests by habit.
4. **Security.** Settings → Advanced Security: Dependabot alerts and Dependabot security updates on.
5. **Actions.** Settings → Actions → General: keep “Read repository contents” as the default workflow permission. A
   spending limit for Actions minutes is in your account's billing settings.

A routine deployment runs from a clean `main` ([deploy](deploy.md#routine-deployment)), so after a merge pull `main` in
the owner's checkout and run `npm ci` once there.

## Before going public

Changing the visibility publishes the whole history, every branch, every pull request with its discussion and the
Actions logs at once. Merge the hardening first and deploy it, then click through, in this order:

1. **Passwords.** The admin accounts get a new, strong password, and every account still on a password from the old
   generator is reset or changed ([deploy](deploy.md#deploying-the-password-hardening)).
2. **Branches.** Delete remote branches that are no longer needed (merged features, old Dependabot branches). Nothing
   secret is in them; it is housekeeping.
3. **Licence.** The owner adds a `LICENSE` file and the matching `license` field in the `package.json` files, or
   decides to publish without one (then the code is visible, not licensed for reuse).
4. **Visibility.** Settings → General → Danger Zone → Change visibility → Public.
5. **Private vulnerability reporting.** Settings → Code security → Private vulnerability reporting → Enable, so
   „Report a vulnerability” in [SECURITY.md](../SECURITY.md) works.
6. **Secret scanning and push protection.** Settings → Code security → Secret Protection: enable secret scanning and
   push protection (free for public repositories). Then check Security → Secret scanning for alerts on the history.
7. **Dependabot and CodeQL.** Dependabot alerts and security updates stay on; enable CodeQL with the default setup.
8. **Actions for outside contributors.** Settings → Actions → General → “Require approval for all external
   contributors” for fork pull requests; keep “Read repository contents” as the default workflow permission.
9. **Protection of `main`** is already in place: pull request required, status check `check`, linear history, no force
   pushes or deletion, also for admins. Nothing to click.
10. **Tidy up.** Turn off Wiki and Projects if unused; set the About text, the website and topics.

A separate infrastructure task, not done yet: a **Content-Security-Policy** header. CloudFront sends the managed
security headers policy, which has no CSP. A custom `aws_cloudfront_response_headers_policy` for the default behaviour
could start from:

```text
default-src 'self'; script-src 'self' 'sha256-<hash of the inline theme script in app/index.html>';
style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self';
connect-src 'self' https://cognito-idp.eu-central-1.amazonaws.com https://<media bucket>.s3.eu-central-1.amazonaws.com
wss://<WebSocket API>.execute-api.eu-central-1.amazonaws.com; object-src 'none'; base-uri 'none';
frame-ancestors 'none'; form-action 'self'
```

Try it as `Content-Security-Policy-Report-Only` first and walk through every screen (`unsafe-inline` styles are there
for React `style` attributes). The same policy with `nosniff` belongs on `/media/*`, which today has no response
headers policy.

## After the design branch lands

`app/src/`, `app/harness/` and `app/tools/` are left out of Prettier while `feat/orbit-polish` is open, so it rebases
without conflicts. Once it is on `main`:

1. Remove the three lines under “Formatted after feat/orbit-polish lands” from [`.prettierignore`](../.prettierignore).
2. `npm run format`, then `npm run check && npm run build` and compare a few screens with `npm run shots`.
3. Commit it alone as `style: format the app with Prettier`, so `git blame` can skip it
   (add its hash to a `.git-blame-ignore-revs` file).
4. Fix the three lint warnings in the app (`react-hooks/exhaustive-deps` twice, `no-useless-assignment` in
   `app/src/live.ts`) and turn `no-useless-assignment` back to an error in `eslint.config.js`.
