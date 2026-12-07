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

## Demo mode

An instance can hand itself to a visitor instead of asking them to register. One
variable does it: `DEMO_MODE` set to the literal `true`, read by the API alone.

### What it turns on

- **A demo dataset on boot.** While the `user` table is empty, the API seeds five
  Demo accounts and four Groups before it serves; a second boot changes nothing.
- **The identity switch.** The sign-in card offers one click per Demo account instead
  of a password field, and the panel switches identity in place, on the same URL.
- **The Reset.** `Réinitialiser la démo` in the panel, plus an automatic one when a
  demo has been left alone past `DEMO_RESET_TTL`.
- **Closed doors.** `POST /auth/sign-up/email` and `POST /auth/change-password` answer
  `404`: the password is published, so anyone could move it and shut the demo's own door.
- **The panel.** A floating box naming who the visitor is, each Demo account's
  Balance and the four Groups; a normal instance answers `404` on its status route and
  renders nothing.

### Run one locally

```bash
DEMO_MODE=true vp dev
```

`vp dev` boots the web app and the API, and `apps/web/StartApi.plugin.ts` starts that
API child with `{ ...process.env }`, so the flag reaches it without a second place to
set it. `apps/api/.env` works too — bun loads it when the API starts in `apps/api` — and
is the easier path if you keep the flag on for a while:

```bash
# apps/api/.env
DEMO_MODE="true"
```

The seed runs only on an empty `user` table. A `dev.db` that already holds your own
account shows the panel but no Demo account; delete the database, or seed the dataset
by hand with `cd apps/api && DEMO_MODE=true bun run seed:demo`.

Only the API reads the flag: the web app renders the panel from `/demo/status` and
knows nothing about demo mode otherwise.

The published credentials, the Reset's rules and the container story are in
[docs/deployment.md](docs/deployment.md) ("The demo instance"); the password itself is
public by design and printed there. The seed source is the other place it lives:
`apps/api/src/shared/application/seedDemoData.uc.ts` (`DEMO_PASSWORD`, `demoAccounts`,
`DEMO_GROUPS`), so read it there rather than retyping it here.

### The demo Groups

Each Group earns its place by one invariant, and a signed-in visitor reaches them from
the panel or by their stable id, `/groups/<id>`:

- `/groups/demo-1-coloc` — `Courses` 10,00 € split three ways, the leftover cent shown.
- `/groups/demo-2-week-end` — a Payback landing exactly at zero, so the Group is settled.
- `/groups/demo-3-anniversaire` — a Service beside an Expense of the same amount.
- `/groups/demo-4-bureau` — a partial Payback and one free seat, taken through
  `/invites/ardoise-demo-invite` by the Demo account that belongs to no Group.

### Turn it off

Remove `DEMO_MODE` (or set it to anything but `true`) and restart. The seed stops, the
panel disappears, registration and the password change answer again. Press the Reset
first, while the flag is still on, so what a visitor left behind is erased before the
instance becomes a normal one. What the flag leaves behind either way is the five Demo
accounts — [docs/deployment.md](docs/deployment.md#turn-the-demo-off) has the SQL that
removes them.

The decision behind all of this, including why the demo closes the credential surface
instead of hiding it, is
[ADR 0009](docs/adr/0009-a-demo-instance-is-a-door-not-a-bypass.md).

## Deployment

Ardoise runs as an Arcane stack behind Nginx Proxy Manager, with images pulled
from the GitHub container registry. The runbook — prerequisites, first deploy,
the NPM host, the acceptance checklist, update and rollback — is in
[docs/deployment.md](docs/deployment.md).
