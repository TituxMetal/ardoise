# Prisma

Prisma writes every `migration.sql`. The agent’s job is the schema and the migrate command.

1. Change tables in `apps/api/prisma/schema.prisma` only.
2. From `apps/api`, run `./node_modules/.bin/prisma migrate dev --name <name>`. Prisma creates `prisma/migrations/<timestamp>_<name>/migration.sql` and applies it to `dev.db`.
3. Specs that concat SQL append that generated folder. `vp run prisma:generate` after the client types change.
   Appending is a checklist, not a rule of thumb: `grep -rln "prisma/migrations" --include=*.spec.ts apps`
   finds every harness, and the ones that replay the whole directory are the ones that need
   no edit next time. See `docs/solutions/prisma/migration-breaks-subset-harnesses.md`.

`vp run prisma:migrate -- --name …` swallows `--name`. Use the local Prisma binary.

`--create-only` when Prisma cannot apply (required column on a non-empty table). Prisma still creates the file. Edit only that generated file, then `prisma migrate dev`.

`dev.db` is the runtime. A migration that exists only as a file is not applied.

The end-to-end suite is the second database: `apps/api/prisma/e2e.db`, replayed from
these same migration files by `apps/web/e2e/prepareDatabase.ts` before every run. It
needs no `prisma migrate` step of its own.
