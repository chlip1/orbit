# Security policy

Orbit holds a group of friends' money matters and everybody's private journal, so a flaw in it is a flaw in their
trust. Reports are taken seriously and handled privately. This page says how to report one, what Orbit protects and
how, and what it knowingly does not.

- [Supported versions](#supported-versions)
- [Reporting a vulnerability](#reporting-a-vulnerability)
- [What happens next](#what-happens-next)
- [What is protected, and how](#what-is-protected-and-how)
- [What the admin can do](#what-the-admin-can-do)
- [In scope](#in-scope)
- [Out of scope](#out-of-scope)
- [Known risks](#known-risks)
- [If a secret gets into the repository](#if-a-secret-gets-into-the-repository)

## Supported versions

| Version                                              | Fixes |
| ---------------------------------------------------- | ----- |
| what runs on `orbit.chlipala.dev`, built from `main` | ✅    |
| anything older                                       | ❌    |

There is one deployment; a fix reaches everybody with the next deploy.

## Reporting a vulnerability

**Do not open an issue or a pull request with the details.**

1. Use **Security → Report a vulnerability** on the [repository page](https://github.com/chlip1/orbit/security)
   (private vulnerability reporting). It opens a private advisory that only the maintainer sees.
2. If the button is missing, ask [@chlip1](https://github.com/chlip1) for a private channel, without any details.

Please include the commit (`git rev-parse --short HEAD`), the steps to reproduce it, ideally in the harness or with
`npm run smoke`, and what an attacker needs to start with and what they gain. Leave out real passwords, tokens,
expenses and journal entries: made-up data shows the problem just as well.

## What happens next

1. You get an acknowledgement, and then either a confirmation or an explanation of why it is not a vulnerability.
2. A confirmed problem is fixed with a test that fails before the fix, and deployed.
3. You are credited, unless you prefer not to be.

Orbit is maintained by one person, so there is no fixed response time; if you hear nothing for two weeks, send a
reminder through the same channel.

## What is protected, and how

| Asset                                          | Who may see or change it                                                                                           | Where it is enforced                                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| An account                                     | its owner; accounts are made only by admins, and an admin can reset any password ([below](#what-the-admin-can-do)) | Cognito with `allow_admin_create_user_only`, passwords of at least 12 characters, ID tokens valid for one hour                   |
| A first or reset password                      | random, about 99 bits; works once, then Cognito makes the person set their own                                     | `backend/src/passwords.ts`, `FORCE_CHANGE_PASSWORD` and the `NEW_PASSWORD_REQUIRED` step in the app                              |
| Every API call                                 | a signed-in account                                                                                                | the JWT authorizer of the HTTP API; only `GET /v1/health` is open                                                                |
| Who is acting                                  | the token's `sub`, never a field of the body                                                                       | `backend/src/handler.ts` and the journal router                                                                                  |
| A journal                                      | through the API, only the account it belongs to; not encrypted beyond AWS storage encryption                       | every repository is built from `sub` and reads and writes only `U#<sub>`; `journal/isolation.test.ts`                            |
| A group's expenses, payments, comments and log | its members; an admin sees every group's name and members, and can add themselves to a group                       | `visibleTo()` on the server, `scopeSnapshot()` in the app; `groups.test.ts`, `groups.ui.test.tsx`                                |
| An expense                                     | added and changed only by the person who paid, with a receipt they uploaded                                        | the handler checks the payer and that the receipt exists in S3 under the author's own prefix                                     |
| Balances                                       | only confirmed payments and undisputed expenses count; shares add up exactly                                       | `backend/src/model.ts`, amounts in whole grosze                                                                                  |
| Chips                                          | a bet moves chips exactly once, also when requests race                                                            | one DynamoDB transaction per bet change, conditioned on the bet and the round; `backend/src/stakes.test.ts`                      |
| The change log                                 | append-only through the API; every member sees the crew-wide entries, including password resets                    | no route updates or deletes a `LOG#` record                                                                                      |
| Groups                                         | created, changed and deleted only by admins                                                                        | the Cognito group `admins` in the token, matched exactly                                                                         |
| The workout log                                | only the Cognito group `workouts`                                                                                  | the feature gate in the journal router; `npm run smoke`                                                                          |
| Notes                                          | rendered as Markdown without raw HTML; only http(s), mailto and tel links, only https images                       | `app/src/day/markdown.ts`, `markdown.test.ts`                                                                                    |
| Storage                                        | nobody directly                                                                                                    | private S3 buckets read only by CloudFront (origin access control), DynamoDB with deletion protection and point-in-time recovery |
| Deployments                                    | the owner, from their own AWS profile                                                                              | [deploy](docs/deploy.md); CI has no AWS credentials                                                                              |

## What the admin can do

Orbit is an app for one group of friends that trust the person running it. That person, the **admin** (the Cognito
group `admins`), is trusted in a way other members are not, and the code does not pretend otherwise:

- **An admin can take over any account, journal included.** „Nowe hasło” in Panel admina, or
  `npm run reset-password`, gives the admin a temporary password for that person. With it the admin can sign in as
  them, set a password of their own and read their private journal. Nothing in the API can tell the admin and the
  person apart once that happens.
- **What makes it visible.** A reset signs the person out on every device (their refresh tokens are revoked; an ID
  token already issued keeps working for up to an hour), their old password stops working, and the crew history shows
  „reset hasła” with who did it, for whom and when, without the password (`member.password-reset`, visible to every
  member). A person whose password changed without them asking knows whom to ask. An account that has only a journal
  (`add-user --journal-only`) has no crew history; its resets are recorded only on the owner's Mac in
  `infra/accounts.local.txt`.
- **An admin can add themselves to any group** (`PUT /v1/baskets/{id}`) and from then on sees its expenses, payments
  and comments like any member. The change is in that group's history (`basket.update`), visible to its members.
- **Whoever runs the AWS account can read everything**, every journal included, straight from DynamoDB and S3. Data is
  encrypted at rest by AWS, not with a key only the person holds.

**Considered and not built: resets that cannot open a journal.** That needs end-to-end encryption: the journal encrypted
in the app with a key derived from the person's own password. A reset would then not unlock it, but neither would
anything else: a forgotten password would lose the whole journal, which for a group of friends is worse than the risk it
removes, and whatever the server does with journal records (validation, habit versions, follow-up to-dos) would have to
move into the app. The chosen model is an admin you trust plus a reset that cannot happen quietly. Run your own copy if
you do not want to trust someone else's admin.

## In scope

- Reading or changing another account's journal without a password reset that shows up in the crew history.
- Seeing anything of a group you are not a member of, without being added to it (which shows up in its history).
- Resetting a password, or adding yourself to a group, without being an admin or without leaving the trace described
  in [what the admin can do](#what-the-admin-can-do).
- Guessing or predicting a temporary password.
- Acting as somebody else, or making the server trust a field it should take from the token.
- Changing balances in a way the rules in the README do not allow: somebody else's expense, an unconfirmed payment, a
  disputed expense, shares that do not add up.
- Changing or deleting the change log through the API.
- Getting an account, admin rights or the workout gate without being given them.
- Cross-site scripting or anything else that runs code in somebody's Orbit.
- A secret in the repository or its history.

## Out of scope

- Somebody who already has the owner's Mac or AWS profile.
- An admin who does what [the admin can do](#what-the-admin-can-do): that is the trust model, not a flaw.
- A member who sees the expenses of a group they belong to: that is the design.
- Denial of service through sheer volume; the API stages are throttled (50 requests a second, bursts of 100).
- The games' fairness beyond the published rules; the chips have no value.

## Known risks

- **Photos, receipts and transfer proofs are served to anyone with the address.** `/media/*` needs no sign-in and no
  signed URL; the keys are random UUIDs under the author's prefix and are only given to members who may see the
  expense, so they cannot be guessed, but an address that leaks (a forwarded link, a screenshot of the address bar)
  stays readable for good, and the files are cached for a year. A transfer proof can show a name and an account
  number. Signed CloudFront URLs or cookies for `media/receipts/*` would close this; not done yet.
- **The session is in `localStorage`** (`orbit.session`), as in most single-page apps. Cross-site scripting would
  expose it, which is why it is in scope above. The refresh token is valid for a year.
- **Temporary passwords are shown to the admin** once, when an account is made or a password reset, and by
  `npm run add-user` and `npm run reset-password` in `infra/accounts.local.txt` on the owner's Mac. They work for
  7 days and only until the person sets their own at the first sign-in. Accounts made before this change may still
  have a permanent password from the old two-word generator: the owner resets them
  ([deploy](docs/deploy.md#deploying-the-password-hardening)).
- **No Content-Security-Policy yet.** CloudFront sends HSTS, `nosniff`, `X-Frame-Options` and a referrer policy, but
  no CSP; notes no longer render raw HTML, and a CSP is a separate infrastructure task
  ([releasing](docs/releasing.md#before-going-public)).
- **Signing out only forgets the session on the device.** It does not revoke the refresh token; an admin reset does.
- **The service worker** caches only the app shell, never `/v1` or `/media`, so private data is not kept offline by it.

## If a secret gets into the repository

Revoke it first: removing the commit does not help, because it stays in clones and caches. Then remove it from the
files, check the logs of whatever it opened, and tell the maintainer privately as above. The files that must never be
committed are listed in [deploy](docs/deploy.md#secrets); `.gitignore` covers all of them.
