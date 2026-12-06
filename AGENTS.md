<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Ardoise

## Mission

Ardoise keeps one honest slate for a Group of friends: it records the Expenses and
Services its Members put in, derives the Balances that follow, and lets a Member settle
them with a Payback — nobody types a Balance in.

## Invariants

Ten rules the code already obeys. Each names where it lives: read that, not this list.

1. The API owns every rule — the equal split, the leftover cents, the Payback cap. The
   web may preview one in a form, never own it. (ADR 0001, ADR 0002)
2. A Balance is derived and never crosses a Group. (`shared/domain/balance.rule.ts`)
3. A Service is not an Expense. (ADR 0002)
4. Membership is by Invite: no directory, no search by name or email. (ADR 0003)
5. A Payback cannot overpay. (`paybacks/domain/payback.entity.ts`)
6. Money is whole cents; euros exist only at the display seam (`lib/amounts.ts`).
7. The domain contract is `AppType`, consumed type-only as `hc<AppType>`.
8. English identifiers, French for what a Member reads. (`GLOSSARY.md` → Language)
9. One origin, one stack, one SQLite file on a volume. (ADR 0008)
10. Nothing is a class. (ADR 0005)

## Boundaries

Not an expense report tool: no approval, no categories, no receipt, no export. Not a
bank: it records what a Member says happened, it never touches money. Not a social
product: a Group is the only container and an Invite the only door. Not multi-currency,
not multi-tenant. Not real-time: a write refreshes the Slate.

## Stack

Bun 1.3.14 workspace (`apps/*`, `tools/*`), TypeScript, Vite+ (`vp`).
`apps/api`: Hono + Prisma 7 on libSQL, better-auth. `apps/web`: React 19, Tailwind 4,
nanostores, react-hook-form + zod. Docker images per app, deployed as an Arcane
stack (see `docs/deployment.md`).

## Verify

Before a task is called done, these pass:

| What                  | Command                                                                      |
| --------------------- | ---------------------------------------------------------------------------- |
| Install               | `vp install`                                                                 |
| Lint / types / format | `vp check`                                                                   |
| Tests                 | `vp test`                                                                    |
| Spec coverage         | `vp run --no-cache check:spec-coverage --all`                                |
| End-to-end            | `vp run test:e2e` (needs the Chromium install; it migrates its own database) |
| Build                 | `vp run -r build`                                                            |

`vp run ready` chains check, test and build. The same gates run in CI
(`.github/workflows/ci.yml`). An agent that cannot run them **says so**. It does not
call a task done on a reading of the code alone.

## Language

This project's docs: **English**. The full rule, including French for visible UI
strings and the identifier constraints, lives in `GLOSSARY.md` (`## Language`) and wins
over the workspace rule.

## Agent skills

### Issue tracker

Claim, implement, close, checkboxes, assignee: `docs/agents/issue-tracker.md`.

### Triage labels

Canonical roles map 1:1 to tracker labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Prisma

Schema, migrate, `migration.sql`, new tables: `docs/agents/prisma.md`.

### Coding standards

Language, files, tests, no `class`: `CODING_STANDARDS.md`. Shape: `docs/architecture.md`. Look and dark theme: `docs/frontend.md`.

## Where artifacts go

| Path                   | Written by        | What                                                      |
| ---------------------- | ----------------- | --------------------------------------------------------- |
| `GLOSSARY.md`          | `domain-modeling` | the product's vocabulary                                  |
| `docs/adr/`            | `domain-modeling` | decisions that are expensive to undo                      |
| `docs/architecture.md` | the project       | the product's shape and constraints                       |
| `docs/agents/`         | the project       | tracker, labels, domain rules, Prisma, adoption scorecard |
| `docs/ideation/`       | `ce-ideate`       | ranked directions, when they have lasting value           |
| `docs/research/`       | `research`        | a dated note settling a question against the source       |
| `docs/solutions/`      | `ce-compound`     | a recurring problem and its fix                           |
| `docs/deployment.md`   | the project       | the deploy runbook                                        |
| `docs/vcs.md`          | the project       | Git and GitHub rules                                      |
| `docs/archive/`        | the project       | closed plans, workflow indexes, dated artifacts           |

A plan lives in its issue. A workflow unit's state lives in a tracker milestone, not in
a file. `docs/archive/` keeps what those two replaced, as records, and nothing in it is
updated to match the code.

Categories inside `docs/solutions/` are emergent: a sub-folder appears when a theme
does.

## Definition of done

A task is done when:

- [ ] the verification commands above pass;
- [ ] the changed behaviour is proven at the seam it crosses — HTTP for the API, a
      component test through the real API for the web, an e2e journey for what a browser
      can see;
- [ ] what was learned and will serve again is banked in `docs/solutions/` — once
      really implemented **and** tested, not before.

## Discipline

Git and GitHub conventions are this project's own: [`docs/vcs.md`](docs/vcs.md).
