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

## Where it lives

- `playwright.config.ts` — ports, database URL, `reuseExistingServer: false`.
- `apps/web/e2e/prepareDatabase.ts` — the reset and the migrations.
- `docs/architecture.md` (`## Tests`) — the layer it belongs to.
