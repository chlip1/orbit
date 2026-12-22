# Deploy

Orbit ships from the owner's Mac with the `default` AWS profile (override with `AWS_PROFILE`), never from CI. The owner
runs routine deployments through Sentinel, a private assistant that is not part of this repository; the first deployment
of a fresh stack, DNS and the first account are done by hand once. DNS for `chlipala.dev` is on Cloudflare and is edited
by hand, always **DNS only (grey cloud)**.

- [Routine deployment](#routine-deployment)
- [Before the first apply](#before-the-first-apply)
- [First deployment of a fresh stack](#first-deployment-of-a-fresh-stack)
- [Cloudflare records](#cloudflare-records)
- [Accounts](#accounts)
- [Deploying the password hardening](#deploying-the-password-hardening)
- [Later](#later)

## Routine deployment

The steps, by hand or through any tool that runs them in this order from a clean `main`:

| Phase                              | Commands                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------- |
| Prepare, without changing anything | `npm --prefix backend run build`, `tofu -chdir=infra plan -out=<plan>`    |
| Review                             | the commit and the whole plan                                             |
| Approve                            | the owner's own step; Sentinel asks for it on a device                    |
| Run, one after another             | `tofu apply <plan>`, `npm run env`, `npm run build`, `npm run deploy:web` |

Nothing asks for a password or a key along the way, and none is ever pasted into a chat, a commit or this
repository: the AWS profile is already on the Mac. Read the plan before you
approve: for a code change it should touch the Lambda and nothing else. `infra/api.zip` is pinned, so the bundle that
was planned is the bundle that ships. The data migration has its own steps ([migration](migration.md)).

After merging a pull request, run `git pull && npm ci` in the owner's checkout before deploying, so the build uses the
same dependencies as CI.

## Before the first apply

`infra/secrets.auto.tfvars` (gitignored, see `secrets.auto.tfvars.example`):

```hcl
aws_profile         = "default"
allowed_account_ids = ["<account id>"]
domain_name         = "orbit.chlipala.dev"
domain_validated    = false
```

The state is local (`infra/terraform.tfstate`, gitignored). Back it up after every apply.

## First deployment of a fresh stack

```bash
# 1. Code
npm ci
npm run check
npm --prefix backend run build && npm run smoke

# 2. Stack without the admin membership (the user does not exist yet)
cd infra
tofu init
tofu plan -var='admin_usernames=[]'          # 39 to add, nothing to change or destroy
tofu apply -var='admin_usernames=[]'

# 3. Certificate: add the CNAME this prints on Cloudflare
tofu output -raw certificate_validation_record
#    wait until it is issued
aws acm list-certificates --region us-east-1 \
  --query "CertificateSummaryList[?DomainName=='orbit.chlipala.dev'].Status"

# 4. First account (writes the crew profile too; password → infra/accounts.local.txt)
npm run add-user -- lukasz "Łukasz"

# 5. Domain on CloudFront and the admin group
#    set domain_validated = true in secrets.auto.tfvars, then
tofu apply

# 6. App DNS: add on Cloudflare
#    orbit  CNAME  <tofu output -raw app_cname_target>   (DNS only)
tofu output -raw app_cname_target

# 7. Apps (the Cognito client id is baked into the bundles, so env comes before build)
cd ..
npm run env
npm run build
npm run deploy:web
```

Then open https://orbit.chlipala.dev, sign in with the temporary password from `infra/accounts.local.txt` and
set your own when the app asks for it. Sign in again if the admin panel does not show up: the `admins` group reaches the
token only at sign-in.

## Cloudflare records

| Name                                              | Type  | Value                                                            | Proxy    |
| ------------------------------------------------- | ----- | ---------------------------------------------------------------- | -------- |
| from `certificate_validation_record` (`_….orbit`) | CNAME | from `certificate_validation_record` (`_….acm-validations.aws.`) | DNS only |
| `orbit`                                           | CNAME | `tofu output -raw app_cname_target` (`d….cloudfront.net`)        | DNS only |

An explicit `orbit` record wins over the `*.chlipala.dev` wildcard.

## Accounts

The Cognito pool is admin-only. The first account comes from the command line, the rest from the app:

```bash
npm run add-user -- <login> "<Name>"                  # Cognito account + crew profile
npm run add-user -- <login> "<Name>" --journal-only   # only the journal
```

The script reads the pool and the table from the OpenTofu outputs and appends a temporary password to
`infra/accounts.local.txt`, which git ignores. Hand it over in person or through a private message. It is 20 random
characters from `node:crypto` (about 99 bits), works for 7 days, and only once: Cognito keeps the account in
`FORCE_CHANGE_PASSWORD` and the app asks for a password of the person's own (at least 12 characters) at the first
sign-in. After that, admins (`var.admin_usernames`) create accounts in the app under Panel admina, with the same kind of
temporary password. The workout log is visible to `var.workout_usernames`.

A forgotten or expired password is reset by an admin: „Nowe hasło” in Panel admina, or

```bash
npm run reset-password -- <login> --by <admin login>
```

Both set a new temporary password, sign the person out on every device (`AdminUserGlobalSignOut`) and write a
`member.password-reset` entry to the crew history: who, for whom, when, never the password. The command line also
appends the password to `infra/accounts.local.txt`. An account with only a journal has no crew profile, so its reset is
recorded only in that file. A reset gives the admin access to the whole account, journal included
([security](../SECURITY.md#what-the-admin-can-do)).

## Deploying the password hardening

What changes for accounts that already exist:

- **Nobody is locked out.** A permanent password stays valid; Cognito only checks the new 12-character minimum when a
  password is set. Sessions keep working.
- **Old passwords are still weak.** Accounts made before this change have a permanent password from the old generator
  (two words from a short list and a three-digit number), unless the person changed it under „Ty”. Cognito cannot tell
  which ones were changed. Ask everyone to change theirs under „Ty”, or force it with `npm run reset-password` (or
  „Nowe hasło”) per login and hand over the temporary password: the person then has to set their own. Start with the
  admin accounts.
- **Order.** Apply the infrastructure together with the code, in one routine deployment: the Lambda role needs
  `cognito-idp:AdminUserGlobalSignOut` for resets and `dynamodb:ConditionCheckItem` for game bets, and without them
  those calls fail with an access error. The pool's password policy goes to 12 characters in the same apply.

## Later

- Code only: [routine deployment](#routine-deployment). By hand it is `npm run check && npm run build && npm run smoke`,
  `tofu -chdir=infra plan` (expect the Lambda and nothing else), `tofu -chdir=infra apply`, `npm run deploy:web`.
- Workout log: add logins to `workout_usernames` in `secrets.auto.tfvars`, apply, the person signs in again.
- Before calling a change done: look at it on a real iPhone (sign in, every tab, add to the home screen,
  offline start, an old `/dzien/` bookmark, status bar colour, the amount keypad, safe areas).

## Secrets

Never in the repository, and all ignored by git: `infra/secrets.auto.tfvars` (the account id and the domain),
`infra/terraform.tfstate*` (the state: back it up after every apply), `infra/accounts.local.txt` (temporary passwords),
`backend/migration.config.local.json` (the migration's pools and buckets, with the account id),
`backend/migration.accounts.local.json` (the migration's account map), `.env.local` (public client ids, written by
`npm run env`). The examples next to them (`*.example`) hold no real values.
