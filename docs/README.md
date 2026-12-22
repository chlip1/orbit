# Orbit documentation

Everything beyond the [README](../README.md), grouped by what you want to do. User-facing copy is quoted in Polish.

## Understand it

| Guide                                | What is in it                                                                                             |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| [Architecture](architecture.md)      | the AWS resources, the request flow, the data, groups and who sees what, the frontend, offline            |
| [API contract](api.md)               | every call with its body and answer, how `@orbit/protocol` ties backend and app together                  |
| [Journal](journal.md)                | the private day journal: records, rules, isolation                                                        |
| [Design system](../design/system.md) | the „Orbita” direction: tokens, type, icons, motion; the exploration is in [design/](../design/README.md) |

## Run and ship it

| Guide                           | What is in it                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| [Deploy](deploy.md)             | routine deployment, the first deployment, DNS, accounts and password resets, secrets |
| [Migration](migration.md)       | the one-off move of the old ledger and journal data into Orbit, and how to undo it   |
| [Releases and CI](releasing.md) | versions, the changelog, what CI checks, the GitHub settings the owner sets once     |

## Work on the code

| Guide                                    | What is in it                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| [Contributing](../CONTRIBUTING.md)       | setup, conventions, tests, commits, pull requests                             |
| [Development](development.md)            | workspaces, every command, TypeScript and the three JavaScript files, linting |
| [AGENTS.md](../AGENTS.md)                | the rules for AI assistants working on the code                               |
| [Security policy](../SECURITY.md)        | how to report a vulnerability, what is protected and how                      |
| [Code of conduct](../CODE_OF_CONDUCT.md) | how we treat each other                                                       |

## Screenshots

[`design/shots/app/`](../design/shots/app/) holds every screen at 390 × 844 and on desktop, in both themes, made by
`npm run shots` from the harness with made-up data. Never add a screenshot of the real app.
