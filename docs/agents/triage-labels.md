# Triage labels

The skills speak in terms of canonical roles. This file maps those roles to the label
strings used in this repo's tracker.

## State roles

| Canonical role    | Label in this tracker | Meaning                                      |
| ----------------- | --------------------- | -------------------------------------------- |
| `needs-triage`    | `needs-triage`        | Maintainer needs to evaluate this issue      |
| `needs-info`      | `needs-info`          | Waiting on the reporter for more information |
| `ready-for-agent` | `ready-for-agent`     | Fully specified, ready for an agent          |
| `ready-for-human` | `ready-for-human`     | Needs human implementation                   |
| `wontfix`         | `wontfix`             | Will not be actioned                         |

## Category roles

The triage skill uses two canonical categories. Map them to this repo's labels:

| Canonical category | Label in this tracker | Meaning                    |
| ------------------ | --------------------- | -------------------------- |
| `bug`              | `bug`                 | Something is broken        |
| `enhancement`      | `enhancement`         | New feature or improvement |

## Work types

| Work type  | Use                          |
| ---------- | ---------------------------- |
| `feature`  | New behaviour                |
| `bug`      | Something broken             |
| `refactor` | Same behaviour, better shape |
| `docs`     | Documentation                |
| `chore`    | Maintenance, dependencies    |
| `deploy`   | Delivery, CI, infrastructure |

Apply **exactly one** work type at issue creation.

An issue carries three labels: one category, one work type, one state.

- A bug carries `bug` for both the category and the work type, so it is one label.
- An enhancement carries `enhancement` plus its work type: `feature`, `refactor`,
  `docs`, `chore` or `deploy`.

The triage skill applies the category and the state; the work type is applied at
creation. Extra work-type labels are not triage roles and do not conflict with the
skill's “one category, one state” rule.

## When a skill mentions a role

When a skill mentions a role (e.g. “apply the AFK-ready triage label”), use the
corresponding label string from this file.

Edit the “Label in this tracker” columns to match whatever vocabulary you actually use.
