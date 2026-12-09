# Make a seed's last write its completion signal

## The problem

The demo seed is not atomic: it writes five accounts and four Groups' worth of rows one use
case at a time, so a boot killed partway leaves half a dataset. The next boot must not read
that as finished, because then every later boot skips, the stack serves a permanently partial
demo, and nobody is told.

The seed used `findByInviteSecret('ardoise-demo-invite')` as its proof. The invite Group's
row and its secret are written **before** that Group's Slate, so the proof existed while the
run was still going: a boot killed inside the last Group passed for a finished one, forever.

Two obvious replacements both fail:

- **Any row count.** The completed dataset must have the rows the dataset defines, so
  `expenses.length === spec.expenses.length` looks right until a visitor deletes an Expense
  of a Demo Group — which the demo invites. The next boot would call the instance
  half-seeded, refuse to start, and take the demo down. Vandalism and a half-write are
  indistinguishable at the row level, and only one of them is an error.
- **A guard on the Group rows alone.** "Every demo Group id exists" is true as soon as each
  Group's row is inserted, which is the _first_ thing `writeGroup` does.

## The fix

Order the write so the completion signal is the **last** write, and pick a signal no route
can set back:

```ts
// writeGroup: the id before the first save, the published secret after the last row.
group.id = spec.id
await deps.groups.save(group) // create, with the secret groupCreate minted
// ... seats, Expenses, Services, Paybacks ...
await deps.groups.publishInviteSecret(group.id, spec.inviteSecret)
```

```ts
// The seed's probe: every Group the dataset defines is either gone or whole.
const datasetIsWritten = async (deps: DemoSeedDeps): Promise<boolean> => {
  for (const spec of DEMO_GROUPS) {
    if (!(await deps.groups.findById(spec.id))) {
      // Deleted by a visitor: nothing is left to be half-written, and the Reset
      // writes it back.
      continue
    }
    if (!(await deps.groups.findByInviteSecret(spec.inviteSecret))) {
      return false
    }
  }
  return true
}
```

The missing-row case is not an oversight: the row's absence is indistinguishable from a
visitor who deleted the Group, and treating it as "unfinished" would take a populated
demo down on the next boot. `seedDemoData.uc.spec.ts` covers all three cases — a Group
gone, a Group half-written, a whole dataset.

What makes it work:

- **The secret is written after the Group's last Payback**, so it cannot outlive a run that
  died inside that Group; and it is written per Group, so a run that died between two Groups
  leaves the later ones unpublished. It generalises for free when a fifth Group is added,
  which the single hard-coded invite secret never would.
- **No route changes an Invite secret.** `rename` writes the name, `leave` deletes seats,
  `save` only adds Members. A visitor can therefore empty a Demo Group and the instance is
  still a finished run; the Reset repaves it on its own clock.
- **A half-written Group is not joinable by its published link**, since the published secret
  does not exist yet. The dataset's own artifact is the signal, so no marker table and no
  migration were needed.

## Where it lives

- `apps/api/src/shared/application/seedDemoData.uc.ts` — `writeGroup` publishes last,
  `datasetIsWritten` is the probe, and the half-seed error keeps its message and runbook
  pointer.
- `apps/api/src/shared/application/seedDemoData.uc.spec.ts` — two tests carry the lesson:
  truncating the last Group back to what a killed boot leaves throws the half-seed error,
  and emptying a Group's rows while its published secret stands is read as complete.
- `apps/api/src/groups/domain/group.repository.ts` — `publishInviteSecret`, documented as
  the seed's own last write.

## What it does not do

It does not repair a half-written run where a Group row survives: the boot still throws and
the operator still deletes the demo accounts or the volume, because a partial dataset is not
something to keep serving. A run that died before writing any Group leaves accounts and no
rows at all, which is indistinguishable from a visitor deleting all four Groups; the boot
treats that as erased, serves no demo Group, and the Reset writes them back. It also does not
make the write atomic. The interval between the last row and the published
secret is still a window — it is just the narrowest one, and the only one whose failure is
visible.
