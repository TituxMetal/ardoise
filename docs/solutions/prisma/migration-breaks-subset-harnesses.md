# A new migration breaks every harness that replays a subset of them

## The problem

Adding `isDemo` to `User` and `Group` broke twelve spec files before either flag was read
anywhere: `no such column: main.user.isDemo`. The Prisma client always names every
declared column, so any table it touches must carry the whole schema, and ten spec files
replay an explicit list of `prisma/migrations/*/migration.sql` instead of the directory.

The lists are not one idiom. Route and use-case specs build a `sessionSql`…`paybackDaySql`
const per migration (`createApp.spec.ts`, `groups.routes.spec.ts`, `expenses.routes.spec.ts`,
`services.routes.spec.ts`, `paybacks.routes.spec.ts`, `users.routes.spec.ts`,
`invites.routes.spec.ts`, `getSlate.uc.spec.ts`); adapter specs build a `sql(name)` helper
around the same list (`prismaUser`, `prismaGroup`, `prismaExpense`, `prismaService`,
`prismaPayback`); and `auth.adapter.spec.ts` replayed exactly one migration because
better-auth only needs `user`, `session` and `account`.

Reading the schema, `docs/agents/prisma.md` and the two harnesses named there does not
find eleven of them. `grep -rln "prisma/migrations" --include=*.spec.ts apps` does.

## The fix

Append the new folder everywhere, and prefer replaying the directory:

```ts
const migrationsDir = fileURLToPath(new URL('../../../prisma/migrations', import.meta.url))
const migrationsSql = readdirSync(migrationsDir)
  .filter(name => existsSync(join(migrationsDir, name, 'migration.sql')))
  .sort()
  .map(name => readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8'))
  .join('\n')
```

`seedDemoData.uc.spec.ts`, `prismaDemo.adapter.spec.ts`, `apps/web/src/lib/testApi.ts` and
`apps/web/src/lib/e2eDatabase.ts` already do this, and they needed no edit when the column
arrived. `auth.adapter.spec.ts` was the trap: one migration was enough until the new
migration redefined `group`, which that harness never creates.

## A column Prisma wants to redefine the table for

Prisma writes SQLite table redefinition (`CREATE TABLE new_group`, `INSERT … SELECT`,
`DROP TABLE "group"`, rename) when a required column arrives. That form needs the table to
exist, so it fails in every harness that replays a subset — a second reason to hand-write
the migration:

```sh
cd apps/api && ./node_modules/.bin/prisma migrate dev --create-only --name demo_flags
```

then edit the generated file down to `ALTER TABLE … ADD COLUMN … BOOLEAN NOT NULL DEFAULT
false` and re-run `prisma migrate dev` to apply it. It reports no drift, because SQLite
column order carries no meaning for the client. Only the generated folder may be edited.

## Where it lives

- `apps/api/prisma/migrations/*_demo_flags/migration.sql` — the two `ALTER TABLE`s.
- `apps/api/src/shared/application/seedDemoData.uc.spec.ts`,
  `apps/api/src/demo/infrastructure/prismaDemo.adapter.spec.ts`,
  `apps/api/src/shared/infrastructure/auth.adapter.spec.ts` — the directory replay.
- `docs/agents/prisma.md` — the rule, with the grep that finds every list.
