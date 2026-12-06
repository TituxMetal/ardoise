# A default client in a component reaches the network from a component spec

## The problem

Components take their client as a defaulted prop (`client = groupsClient`), which is what
makes a spec able to inject the in-process API. The reverse is not free: a spec that
renders the component **without** injecting one falls back to the real client, whose
`baseUrl` is `/api`. Under happy-dom a relative URL resolves against `http://localhost:3000`,
so the spec performs a real HTTP request. Two outcomes, both bad:

- a developer's dev server answers it, and the spec passes or fails on that server's state
  — a demo-mode API on port 3000 would flip a "normal instance" spec into demo mode;
- nothing answers, the request fails, the component's `catch` hides it, and the suite is
  green but talking to the void.

Observed while hiding the registration path: eight `GET /api/demo/status` lines in a run
that should have touched no network.

## The fix

A spec whose components default to a real client mocks the **feature barrel** that exports
it, per file:

```ts
vi.mock('~features/demo', () => ({ demoClient: { status: async () => null } }))
```

When the same spec also imports runtime values from that barrel (the harness imports the
client factory), keep the rest with `importOriginal`:

```ts
vi.mock('~features/demo', async importOriginal => ({
  ...(await importOriginal<object>()),
  demoClient: { status: async () => null }
}))
```

The component's own spec injects a client instead, and drives it through the real API.

## Where it lives

- `apps/web/src/features/session/components/SessionForms.spec.tsx`
- `apps/web/src/pages/AuthPage.spec.tsx`, `apps/web/src/pages/InvitePage.spec.tsx`
- `apps/web/src/lib/testApi.ts` — the harness a spec should inject, not bypass
