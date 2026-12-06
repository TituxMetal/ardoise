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

## Own the ports too

A database of its own is only half of it: the suite must also be sure the API answering
the proxy is the one it started. `reuseExistingServer: false` guards the web URL, but
nothing guarded the API port — and `bun --watch` **keeps running** after `Bun.serve`
fails to bind, so a foreign API on `:3001` let the whole suite pass while writing its
users into that process's database.

Two guards, and they answer different questions:

- `startApi` probes the port before it spawns anything (`apps/web/portCheck.ts`), so the
  common case fails at once with a message that names the port.
- A probe is check-then-use: another process can take the port in the gap. So the dev
  server **does not listen until the API it started prints its `listening on` line**.
  That line is the only proof of ownership a probe cannot give, and a bind failure never
  prints it, so the web server dies instead of proxying a stranger.

The same ordering protects the reset: `prepareDatabase.ts` refuses to delete the database
while something answers on the API port, and because a booting suite has its API up
before its web server listens, that is exactly "another run owns this file". The web port
needs no check of its own: Playwright refuses `url` conflicts before it runs the command.

## Where it lives

- `playwright.config.ts` — ports, database URL, `reuseExistingServer: false`.
- `apps/web/e2e/prepareDatabase.ts` — the reset and the migrations.
- `docs/architecture.md` (`## Tests`) — the layer it belongs to.
