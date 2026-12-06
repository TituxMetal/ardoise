# Prepare a Playwright database before the run, not in `globalSetup`

## The problem

Playwright's `globalSetup` looks like the place to create and migrate the database an
end-to-end suite owns. It is not: Playwright starts every `webServer` from
`playwright.config.ts` **before** it runs `globalSetup`, so by the time the hook fires
the API has already opened the file. Deleting and recreating it there pulls the database
out from under a live process — on SQLite the old inode keeps taking writes while a new
empty file sits at the path, and the run fails in ways that look unrelated.

The ordering is visible in the runner (`createGlobalSetupTasks` spreads
`createPluginSetupTasks`, which is where the web server plugin is set up) and easy to
miss from the docs.

## The fix

Prepare the database _before_ Playwright starts anything, in the web server command
itself:

```ts
webServer: {
  command: 'bun e2e/prepareDatabase.ts && vp dev --port 1338',
  cwd: 'apps/web',
  env: { ...process.env, DATABASE_URL: databaseUrl }
}
```

`&&` keeps it sequential: the script finishes, then the server boots with the file
already migrated. The script reads the same `DATABASE_URL` the config just set, so there
is one source of truth and no second copy of the path. `webServer.env` **replaces** the
environment, so `process.env` has to ride along or the server loses `PATH`; an explicit
variable still beats `apps/api/.env`, which is what keeps the suite off `dev.db`.

A reset on every run (delete the file and its `-journal`, `-wal`, `-shm` sidecars, then
replay `prisma/migrations/*/migration.sql`) is what makes two runs in a row behave the
same. Replaying the SQL is the idiom `apps/web/src/lib/testApi.ts` already uses for the
component layer.

## Two servers, one suite: readiness is not the URL

`reuseExistingServer: false` reads like "never use a server I did not start". It is not:
Playwright checks whether the URL is free **before** spawning the command, and then, while
waiting, accepts an HTTP answer from **any** server that came up there first. A second
`vp run test:e2e` starting ~300 ms after the first had its own server fail
(`port 3001 is already in use`) and still reported 11 passed, against the first run's web
server, API and database. A false green is the worst outcome this suite can produce.

`webServer.wait.stdout` closes it: Playwright waits for the URL line on **our own
process's stdout**, and races that against the process exiting. A foreign server cannot
print into our stdout, so adoption is impossible, and if our server dies the run fails
loudly with its own error. `url` is deliberately gone — setting both makes Playwright
race them, and the URL wins exactly when a stranger owns the port.

The same reasoning explains which side owns the port probe. `startApi` cannot hold it:
Vite re-runs `configureServer` on a config change _before_ closing the old server, so a
probe there sees its own API child and refuses the restart. The probe belongs to the
preflight, `apps/web/e2e/prepareDatabase.ts`, which runs once, before anything is opened:
it refuses to reset the database while anything answers on the suite's ports, and it
requires `WEB_ORIGIN` and `API_PORT` so the guard cannot be skipped silently.

Measured after the fix, launches 0.25 s to 2.5 s apart: exactly one run green, the other
stopped before it ran a test, with a message naming the port.

## The lock is only as good as its path

`prepareDatabase.ts` deletes a file, so what it deletes must be the file the client opens.
`fileURLToPath('file:./prisma/dev.db')` yields `/prisma/dev.db` while libSQL resolves the
same DSN against the process cwd: a relative `DATABASE_URL` made the script migrate one
file and delete another — in the worst case `dev.db` (the exact value in
`apps/api/.env`). It now refuses anything that is not an absolute `file:/` URL.

## Where it lives

- `playwright.config.ts` — ports, database URL, `reuseExistingServer: false`.
- `apps/web/e2e/prepareDatabase.ts` — the reset, the migrations, the port refusal.
- `apps/web/src/lib/isPortTaken.ts` and `e2eDatabase.ts` — the guard and the reset, with
  specs: moving the guard after the delete fails one.
- `docs/architecture.md` (`## Tests`) — the layer it belongs to.
