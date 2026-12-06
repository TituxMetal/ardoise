# A demo-mode journey needs its own web server, and its own reset interval

## The problem

`DEMO_MODE=true` closes `POST /auth/sign-up/email`, hides the registration path, and seeds
the dataset the panel reads. Every browser journey this suite already had starts by
registering an account: `helpers.reachRegistration` clicks **Créer un compte**, a link a
demo instance does not show, and `signUp` posts to a route that now answers `404`.

Turning the flag on for the suite's single `webServer` therefore turns the run red for a
reason that has nothing to do with the change under test — and keeps it red, because those
journeys cannot be rewritten into sign-ins without losing what they prove (a new account,
a new Group, an Invite from another session).

## The fix

`webServer` accepts an **array**. Run two instances side by side, each with its own port,
API port, database file and environment:

```ts
webServer: [
  server({ webPort: 1338, apiPort: 3001, origin: webOrigin, databaseUrl }),
  server({
    webPort: 1339,
    apiPort: 3002,
    origin: demoWebOrigin,
    databaseUrl: demoDatabaseUrl,
    demoMode: true
  })
]
```

`webServer.env` is per server, so `prepareDatabase.ts` — which reads `DATABASE_URL`,
`WEB_ORIGIN` and `API_PORT` from its own environment — resets and probes the right file and
the right ports without a second code path. A spec reaches the demo instance by overriding
the context's base URL, not the project's:

```ts
const context = await browser.newContext({ baseURL: demoWebOrigin })
```

## Three traps, all paid for

**The config cannot import a module that touches `import.meta`.** Playwright loads
`playwright.config.ts` through a CommonJS require; a local ESM module that reads
`import.meta.url` inside it dies with `ERR_REQUIRE_CYCLE_MODULE` before a single test is
collected. The config and the specs still share the ports — through a dependency-free
constants module, with the `fileURLToPath` database paths computed in the config itself.

**The button's interval outlives a failed test.** Playwright retries a failed test against
the _same_ running server. The second press of **Réinitialiser la démo** inside
`DEMO_RESET_MIN_INTERVAL` (5 min by default) answers `409`, so the retry fails for its own
reason. The demo server sets `DEMO_RESET_MIN_INTERVAL=1`, in seconds, which is enough for a
retry and still exercises the gate.

**The floating panel sits on the content.** `DemoPanel` is `fixed bottom-4 right-4`, so on a
1280×800 window it covers the bottom-right of whatever page is open and Playwright refuses to
click through it (`<li> … intercepts pointer events`). The journey shrinks it first with
**Réduire la démo** — a real affordance, not a test hook. This is a genuine layout finding,
not only a test one: a page whose primary action lands under the panel needs the content to
reserve room for it.

## Where it lives

- `playwright.config.ts` — the `server()` factory, both servers, the retry interval.
- `apps/web/e2e/suite.ts` — the ports and origins, and nothing else, so both sides agree.
- `apps/web/e2e/demo.spec.ts` — the journey: switch identity, land back on the same page,
  write an Expense, press the Reset, and find the write gone.
- `apps/web/e2e/helpers.ts` — `addExpense` and `waitForApi` are shared by both instances.
