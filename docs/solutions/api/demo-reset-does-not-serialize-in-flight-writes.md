# The Reset does not serialize the writes already in flight behind it

## The problem

The lazy Reset is a middleware, and the middleware runs **before** the route of the
request that noticed the demo was due — not between that request and every other one.
So the Reset is alone only against other Resets: the gate's mutex keeps two concurrent
requests from resetting twice over SQLite, and says nothing about a demo write another
request started a moment earlier and has not committed yet.

That write can land after the Reset's deletion step. `resetDemoData` deletes with
`deleteMany({ where: { isDemo: true } })` and then replays the dataset; a save that
looked for its demo Group before the delete, found no row, and is about to `create` it,
writes the Group back in the middle of the replay. The demo then holds one Group the
dataset never put there: a stray Demo Group, with whatever seats and Slate the write
carried, sitting beside the four fixed ids.

## Why not serialize it

Closing the window means every demo write taking a lock the Reset holds for its whole
run: the credential restores, the deletion, the replay, the session cleaning and one
real better-auth sign-in that proves the restored password. That is not a small critical
section, and the lock cannot be one SQL transaction either — half of the Reset writes
through better-auth's credential capacity, not through the app's tables, so an
application-level mutex over _all_ demo writes would be the only shape that works. A
single-user demo would queue behind it for nothing.

What it would buy is narrowing a window of milliseconds on an instance whose whole
dataset is disposable. What it would cost is a global write bottleneck on the demo, and
a second lock to reason about beside the gate's. That trade is not worth taking for a
defect that repairs itself.

## The honest bound

- **At most the rows a write in flight was creating**, one per such write, at an id the
  dataset does not use. Nothing is duplicated at a fixed id: the replay erases whatever
  sits at `spec.id` before writing it, so a Group a visitor's join recreated at
  `demo-4-bureau` comes back with the dataset's seats and none of the visitor's. A stray
  is a fifth Group with a random id, and a write that lands _after_ the replay's own
  save can still add a seat to a replayed Group — that window is what the mutex does
  not cover.
- **It is marked demo.** `prismaGroupAdapter.save` persists `isDemo` on the aggregate,
  so the stray is swept by the next `deleteDemo` — the next Reset, whether a press or
  the lazy path once the TTL has elapsed. The next Reset erases and replays, as always.
- **Until then it is visible.** `/demo/status` lists demo Groups, so the panel shows one
  more Group than the dataset has. No real User's Group, seat, name or session is
  touched: the Reset never deletes outside `isDemo`.
- **It cannot happen to a real Group.** The demo flag is what both the delete and the
  stray write carry; a write into a Group a real User made is not a demo write and is
  not replayed.

## Where it lives

- `apps/api/src/demo/presentation/demoReset.middleware.ts` — `gate.observe()` before
  `next()`, the ordering this note is about.
- `apps/api/src/demo/application/demoResetGate.uc.ts` — the mutex, and why it guards
  Resets against each other and nothing else.
- `apps/api/src/demo/application/resetDemoData.uc.ts` — the load-bearing order:
  `deleteDemo()`, then the replay, then the sign-in probe.
- `apps/api/src/groups/infrastructure/prismaGroup.adapter.ts` — `deleteDemo()` and the
  `create` branch that can write a demo Group back.
- `docs/adr/0009-a-demo-instance-is-a-door-not-a-bypass.md` — the Reset, its TTL, and
  the mutex, stated as accepted.
