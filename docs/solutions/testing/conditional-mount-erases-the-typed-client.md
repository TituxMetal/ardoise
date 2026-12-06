# A conditional mount erases the route from the typed client

## The problem

A surface that only exists on some instances looks like a `if` in the composition root:

```ts
const app = baseRoutes()
const mounted = demoSettings.demoMode ? app.route('/demo', demoRoutes()) : app
```

`hc<AppType>` then loses every demo path. `app.route()` returns a `Hono` with a **wider**
route schema, so the two branches are a union, and `AppType = ReturnType<typeof createApp>`
is a union too. Hono's client reads a schema, not a union of schemas: the least common
shape wins and `client.demo.status.$get()` is a type error — measured, not assumed, with a
two-line probe against the repo's own `tsconfig`.

The web client imports `AppType` type-only, so `vp check` is where this shows up, far from
the `if` that caused it.

## The fix

Gate the group inside the sub-app, and mount it unconditionally:

```ts
return new Hono<AppEnv>()
  .use('*', async (c, next) => {
    if (!demoSettings.demoMode) return c.notFound()
    await next()
  })
  .get('/status', ...)
```

One gate on the whole mount instead of a branch per route, the schema stays flat, and an
instance with the flag off answers `404` for every path under it — which is exactly the
contract the interface reads. The closure is config-driven, the same shape
`createAuthOptions` uses for `disabledPaths`.

Trade-off, stated so nobody is surprised: the type says the route exists on every
instance, while a normal deployment answers `404`. That is the contract, not a lie — a
`404` is an answer, and the web client turns it into `null`.

## Where it lives

- `apps/api/src/demo/presentation/demo.routes.ts` — the gate.
- `apps/api/src/createApp.ts` — the unconditional `.route('/demo', ...)`.
- `apps/api/src/demo/presentation/demo.routes.spec.ts` — a normal instance answers `404`.
