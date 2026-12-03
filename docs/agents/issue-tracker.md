# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all
operations.

## Archived sibling: FORK-ardoise

`TituxMetal/FORK-ardoise` is archived read-only and merged into this repo's history. Its
issues and pull requests remain the record for the September and October work it
carried. Reference them with the owner, as `TituxMetal/FORK-ardoise#13`, because the two
number spaces collide. `docs/archive/workflow/` keeps both index sets side by side, each
naming its tracker.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..." --label "<work type>"`.
  Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments`
  with the appropriate `--label` and `--state` filters.
- **Comment**: `gh issue comment <number> --body "..."`.
- **Apply or remove a label**: `gh issue edit <number> --add-label "..."` /
  `--remove-label "..."`.
- **Close**: post the explanation first, then `gh issue close <number>`.
- **Assign**: `gh issue edit <number> --add-assignee @me`.
- **Sub-issue**: `gh issue create --parent <parent> ...`, or
  `gh issue edit <parent> --add-sub-issue <child>` afterwards. Older `gh` versions:
  put `Part of #<parent>` at the top of the child body.
- **Blocking**: use GitHub's native issue dependencies where available. Otherwise put
  `Blocked by: #<n>, #<n>` at the top of the child body. A ticket is unblocked when
  every blocker is closed.

Infer the repo from `git remote -v`; `gh` does this automatically inside a clone.

## Labels

Three families, created once per repository:

- **Category**: `bug`, `enhancement`. Applied by the triage skill.
- **Work type**: `feature`, `bug`, `refactor`, `docs`, `chore`, `deploy`.
  Apply exactly one at issue creation.
- **State**: the five roles in `triage-labels.md`.

Create them with:

```sh
gh label create "enhancement" --description "New feature or improvement"
gh label create "bug" --description "Something broken"
gh label create "feature" --description "New behaviour"
gh label create "refactor" --description "Same behaviour, better shape"
gh label create "docs" --description "Documentation"
gh label create "chore" --description "Maintenance, dependencies"
gh label create "deploy" --description "Delivery, CI, infrastructure"

gh label create "needs-triage" --description "Maintainer needs to evaluate"
gh label create "needs-info" --description "Waiting on the reporter"
gh label create "ready-for-agent" --description "Fully specified, ready for an agent"
gh label create "ready-for-human" --description "Needs a human"
gh label create "wontfix" --description "Will not be actioned"
```

Use the GitHub UI if you prefer. The important part is that the labels exist before
the first issue is created; `gh issue create --label` fails on an unknown label.

## Milestones

A GitHub milestone carries the workflow unit's slug and groups its issues and pull
requests. It replaces `docs/agents/workflow/<slug>.md`. Create it once per unit, in
the GitHub UI under **Issues → Milestones**, or with:

```sh
gh api repos/:owner/:repo/milestones -f title="<slug>"
```

Assign an issue to it with `gh issue edit <number> --milestone "<slug>"`.

## Pull requests as a request surface

**No.** Set to `yes` only if this repo treats external pull requests as feature
requests. `/triage` reads this flag.

## Another tracker

If this project does not use GitHub, replace this file with the equivalent for its
tracker. The workflow's GitHub-specific rules — pull requests, `Closes #n`,
milestones — then do not apply; declare the equivalents here.
