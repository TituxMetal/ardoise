# Fix a seeded id before the first save, the way the seed fixes the Invite secret

## The problem

A demo Group's id has to be the same after every Reset, so that a `/groups/<id>` link a
visitor shared yesterday still opens the Group today. The obvious way to get one —
create the Group, then write the id — does nothing:

- `groupCreate` mints `crypto.randomUUID()` for the id **and** for the Invite secret.
- `prismaGroupAdapter.save` persists both in its `create` branch only. A second save of a
  Group that already exists compares the Members and ignores the id and the secret.

So a seed that sets `group.id = 'demo-1-coloc'` after `writeDemoDataset` has saved it
changes the aggregate in memory and leaves the row where the uuid put it. The dataset then
looks right in the same process and comes back under a new id after the next Reset.

## The fix

Assign both fields on the aggregate, before its first save:

```ts
const group: Group = groupCreate(
  groupNameFrom(spec.name),
  memberOf(accounts[creator].id, accounts[creator].name),
  true
)
group.id = spec.id
await deps.groups.save(group)
// ... the seats and the whole Slate ...
await deps.groups.publishInviteSecret(group.id, spec.inviteSecret)
```

The id is the field that has to sit on the aggregate before its first save. The Invite
secret is the exception: the seed now publishes it **after** everything else, so a run that
dies mid-write cannot leave a Group whose published link says the run finished — see [Make a seed's last write its completion signal](./make-a-seeds-last-write-its-completion-signal.md).

Two things make it safe:

- **Nothing validates a UUID.** The id is a string the router hands to `findById`, the
  Prisma column is `String`, and the demo's delete set goes by `isDemo`, not by any id. So
  the ids can be the readable `demo-1-coloc`, `demo-2-week-end`, `demo-3-anniversaire`,
  `demo-4-bureau` — which also makes shared links self-explanatory.
- **They sort in scenario order.** `readGroups` orders by `id`, so the numeric prefix gives
  the panel a stable order: the leftover cents, the Payback at zero, the Service beside its
  Expense, the free seat. Any other prefix would leave the panel in whatever order SQLite
  felt like.

## What it costs

The fixed ids make `deleteDemo()` plus a replay the only way to restore the dataset: a
second seed cannot write "the same Group" idempotently, because the id already exists. That
is already the Reset's design (erase, then replay), so nothing extra was needed.

## Where it lives

- `apps/api/src/shared/application/seedDemoData.uc.ts` — `writeGroup`.
- `apps/api/src/shared/application/seedDemoData.uc.spec.ts` — the ids, the secrets, and the
  Group order are asserted as values.
- `apps/api/src/demo/application/resetDemoData.uc.spec.ts` — "leaves the four Group ids a
  shared link points at exactly where they were".
- `apps/api/src/demo/presentation/demo.routes.spec.ts` — the four ids as `/demo/status`
  answers them; `apps/web/e2e/demo.spec.ts` — a browser opening `/groups/demo-1-coloc` after
  a Reset.
