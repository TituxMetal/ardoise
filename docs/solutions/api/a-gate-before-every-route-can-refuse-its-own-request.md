# A gate that runs before every route can refuse the request that satisfied it

## The problem

The demo's Reset is lazy: a middleware mounted with `use('*', …)` runs on every API
request, and the first request that finds the demo older than its TTL resets it before
any route answers. The panel's button is a route under that same mount, so a press that
arrived after the TTL reset the demo in the middleware and was then refused by the
route's own interval check — `409`, for the interval the Reset it had just triggered
began.

Nothing in the route was wrong on its own, and no unit test of either half can see it:
the middleware is correct, the interval rule is correct, and the bug lives in their
composition. The visitor reads a refusal for the action they just performed, and the
panel says "La démo vient d'être réinitialisée" about a Reset that already happened.

## The fix

Give each clock the history it actually guards. The interval is the **button's**, so it
is read against the last press, not against the last Reset of any kind:

```ts
if (lastPressAt !== null && !demoResetElapsed(lastPressAt, now, settings.resetMinIntervalMs)) {
  return { pressed: false, lastResetAt: lastResetAt ?? lastPressAt, retryAt: … }
}
```

The two states stay distinct: `lastResetAt` is what the panel is told (any Reset, lazy or
pressed), `lastPressAt` is what the button is held to. A press that arrives behind the
lazy path now runs, and hammering is still refused — a lazy Reset is only ever due after
the TTL, by which time no press can be recent.

## Where it lives

- `apps/api/src/demo/application/demoResetGate.uc.ts` — the two instants and the press.
- `apps/api/src/demo/application/demoResetGate.uc.spec.ts` — `observe()` then `press()`
  at the TTL, and the next press still refused.
- `apps/api/src/demo/presentation/demoReset.routes.spec.ts` — the same, through
  `POST /demo/reset` on a demo past its TTL.
- `docs/deployment.md` — "When it refuses" now says the interval counts from the
  previous press.

The same shape bit the Reset once more, one line from the end: it closes with a real
server-side sign-in to prove the restored hash, and that call mints a real session. A
probe that proves credentials is a write. Deleting the demo sessions again after it is
what keeps a Reset from leaving one signed-in identity behind per run.
