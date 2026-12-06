# Ardoise

Expenses, services and paybacks between friends, organised in groups.

## Development

Prerequisites: Bun 1.3.14 (`devEngines.packageManager` downloads it) and the Vite+
CLI, which provides `vp`.

```bash
vp install                            # the workspace, plus the generated Prisma client
cd apps/api && vp run prisma:migrate  # creates or updates the local SQLite database
cd ../.. && vp dev
```

`vp dev` boots the web app (Vite, http://localhost:1337) and the API (Hono, http://localhost:3000). The web app proxies `/api` to the API.

`apps/api/.env` is optional: `DATABASE_URL` falls back to `file:prisma/dev.db` and
the auth secret to a development default. Copy `apps/api/.env.example` to override
it.

```bash
vp check                                      # format, lint, types
vp test                                       # unit and component specs
vp run --no-cache check:spec-coverage --all   # every source file has its mirror spec
```

`vp run test:e2e` runs the Playwright suite on its own database, ports and API — it
creates and migrates `apps/api/prisma/e2e.db` itself and never touches `dev.db`. It
needs only the Chromium install (`vp exec playwright install chromium`). `vp run ready`
chains check, test and build.

## Deployment

Ardoise runs as an Arcane stack behind Nginx Proxy Manager, with images pulled
from the GitHub container registry. The runbook — prerequisites, first deploy,
the NPM host, the acceptance checklist, update and rollback — is in
[docs/deployment.md](docs/deployment.md).
