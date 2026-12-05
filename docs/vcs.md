# VCS conventions

These are the project's own Git and GitHub rules.

## Two tiers

A rule is tunable only if what consumes it is named.

**Tier 1 — consumed by a tool.** A skill parses it, or GitHub stops behaving as
expected. Not freely relaxable: changing one means changing its consumer.

| Rule                                         | What consumes it                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Triage labels and their three families       | the triage skill, `docs/agents/triage-labels.md`                                         |
| A milestone carries the workflow unit's slug | it replaces `docs/agents/workflow/<slug>.md`; dropping milestones reinstitutes that file |
| Rebase-merge into `main`; never squash       | the merging subagent of `implement-spec`                                                 |

**Tier 2 — convention only.** Wording and habits, relaxable as the project learns.

| Rule                      | Default                                  |
| ------------------------- | ---------------------------------------- |
| Branch prefix, type words | the work type in full words              |
| Commit subject length     | at most 72 characters                    |
| Assignee                  | every issue and pull request is assigned |

## Branches

The name is the work type in full words, a slash, then a short description.

```text
feature/shared-date-input
```

Allowed types: `feature`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`. Never the
abbreviation `feat` in a branch or an issue title: the full word is `feature`.

## Issue titles

The work type in full words, the area in parentheses, then the outcome.

```text
feature(groups): allow renaming a group
```

## Pull requests

The title is the issue's title when there is one. The body has three parts: what
changes, why, and how it was verified. The last line is `Closes #<number>` when the
pull request closes an issue, and the body simply ends when it does not.

## History

The work commits are the record of how the work happened, so no step in the chain may
erase one.

The pull request merges by **rebase-merge**. An agent merging a ticket branch — the
merging subagent of `implement-spec`, and any future equivalent — never squashes that
branch and never force-pushes its own: the final rebase-merge only replays commits that
still exist.

Merge commits stay deliberate rather than routine. The only two in the history are both
the `FORK-ardoise` archive import, which is what deliberate looks like.

## Assignee

Every issue and every pull request is assigned. By default, the repository owner. No
orphan work.

## Labels

Three families, created in advance in the repository:

| Family    | Labels                                                                        | Applied                          |
| --------- | ----------------------------------------------------------------------------- | -------------------------------- |
| Category  | `bug`, `enhancement`                                                          | by the triage skill              |
| Work type | `feature`, `bug`, `refactor`, `docs`, `chore`, `deploy`                       | at issue creation                |
| State     | `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` | by the triage skill or the human |

One category, one work type, one state.

A bug carries `bug` for both the category and the work type, so it is one label. An
enhancement carries `enhancement` plus its work type (`feature`, `refactor`, `docs`,
`chore` or `deploy`).

The **work type is mandatory at creation**. The state is optional: a skill may add it,
otherwise the human adds it during triage. The category is applied by the triage skill.

Any other label is removed. The exact `gh` commands are in `docs/agents/issue-tracker.md`.

## Milestones

A GitHub **milestone** carries the workflow unit's slug and groups its issues and pull
requests. It replaces `docs/agents/workflow/<slug>.md`. The state lives in GitHub;
there is no file to maintain.

## Commits

Conventional Commits: the prefix is `feat:`, `fix:`, `docs:`, and so on. The subject is
imperative, in English, at most 72 characters. No `wip`, `fix` or `update`. The body is
short: why the change, and how it was verified. A longer body is allowed only when the
trade-off is non-obvious.
