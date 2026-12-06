# Deployment

Ardoise runs as one Arcane stack on a VPS, behind Nginx Proxy Manager (NPM).
A single HTTPS hostname terminates TLS at NPM and reaches only the web container;
the web container proxies `/api` to the API container over the stack's networks.
The SQLite database lives on a named volume, so restarts and stack redeploys keep
the Groups, Invites, Expenses, Services and Paybacks already recorded.

This runbook is for the first deploy, the update and the rollback. It assumes no
knowledge of the source.

## Prerequisites

These must already exist on the server. The stack attaches to them and never
creates them.

- Docker with Arcane, running the other stacks.
- The external Docker networks `reverse-proxy-nw` and `default-nw`.
- NPM attached to `reverse-proxy-nw`, with a public hostname and a TLS
  certificate for it.
- Nothing to authenticate: both images are public on the GitHub container
  registry, and stay public, so the stack pulls them anonymously.

The images themselves are published by CI: every push to `main` builds
`ghcr.io/tituxmetal/ardoise-api` and `ghcr.io/tituxmetal/ardoise-web`
under a `sha-<hash>` tag, and the commit that is newest on `main` also tags them
`prod` and `latest`.

## First deploy

1. In Arcane, create a stack and paste the contents of `docker/compose.yaml`.
2. Add the stack environment variables below, with your own values.

| Variable                  | Service | Value                         | Meaning                                                                                                                                                                                                        |
| ------------------------- | ------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`            | api     | `file:/data/ardoise.db`       | The SQLite database on the stack volume; the Prisma CLI and the runtime resolve the same file.                                                                                                                 |
| `BETTER_AUTH_URL`         | api     | `https://ardoise.example.com` | The public origin of the site: the scheme and hostname a browser uses.                                                                                                                                         |
| `BETTER_AUTH_SECRET`      | api     | output of the command below   | Signs sessions. At least 32 characters, and never the placeholder committed in `apps/api/.env.example`.                                                                                                        |
| `RUN_MIGRATIONS`          | api     | `true` (the default)          | Applies pending database migrations on boot, before the API serves; set `false` to skip them.                                                                                                                  |
| `DEMO_MODE`               | api     | `true` for a demo, else unset | Turns the instance into a demo: it seeds the demo dataset on boot while the database is empty, refuses registration and the password change, and publishes the demo account. Off unless set to exactly `true`. |
| `DEMO_RESET_TTL`          | api     | `86400` (the default)         | A demo left alone for this many **whole seconds** comes back fresh on the next request: the Reset runs then, no scheduler involved. A non-numeric or zero value falls back to the default.                     |
| `DEMO_RESET_MIN_INTERVAL` | api     | `300` (the default)           | Whole seconds the panel's Reset button waits between two presses, so hammering cannot keep the demo empty. A press that arrives early is refused and told when to retry.                                       |
| `API_URL`                 | web     | `http://ardoise-api:3000`     | Where the web container forwards `/api` calls; the API's name on the stack's networks and its fixed port.                                                                                                      |

Generate the secret on the server or your machine, and paste the output:

```bash
openssl rand -base64 32
```

The API container refuses to start if `BETTER_AUTH_SECRET` is missing or shorter
than 32 characters. That check is a floor, not a guarantee: the example value in
`apps/api/.env.example` is long enough to pass it, so never paste it.

3. Deploy the stack. The API applies the migrations to the empty volume, and the
   web container starts once the API answers its health check.

## The NPM host

Create a Proxy Host pointing the hostname at the stack:

- Domain Names: your hostname.
- Scheme: `http`, Forward Hostname: `ardoise-web`, Forward Port: `3000`.
- Enable the certificate for the hostname and force SSL.

Port `3000` is the fixed port the web container listens on. Only the web
container needs a proxy host; the API publishes no host port and NPM never
targets it directly.

**HTTPS is mandatory.** better-auth names the session cookie
`__Secure-better-auth.session_token` and marks it `Secure`, and a browser refuses
to store a `Secure` cookie delivered over plain HTTP. On a plain-HTTP origin
sign-in appears to succeed while no session persists, and nothing appears in the
server logs to explain it. Do not deploy Ardoise on a bare IP address or before
the certificate is issued.

## Verify the deployment

This checklist is for a normal instance: it registers its own Users, so it needs
`DEMO_MODE` left off. A demo instance answers `404` to `POST /auth/sign-up/email`;
see [The demo instance](#the-demo-instance).

Run these against `https://<hostname>` after the stack is up:

- [ ] Register the first User.
- [ ] Create a Group.
- [ ] Copy the Group's Invite link, open it in a private window, register a
      second User and join the Group.
- [ ] Record an Expense in the Group.
- [ ] Record a Service in the Group.
- [ ] Record a Payback between the two Members.
- [ ] Reload the page: the session persists.
- [ ] Open a deep link such as `/groups/<id>` in a fresh tab: the page loads
      instead of a 404.

## The demo instance

A demo instance is one stack variable: `DEMO_MODE` set to the literal `true` on
the `api` service. It turns on two things at once, so there is no second switch
to remember.

- **The demo dataset.** On boot, after `prisma migrate deploy` and before the API
  serves, the container seeds the fixed dataset below while the `user` table is
  empty. A second boot changes nothing, and a stack that already holds real Users
  never gets a known-password account.
- **A closed credential surface.** `POST /auth/sign-up/email` and
  `POST /auth/change-password` answer `404`. Registration would fill the database
  with strangers, and the demo password is published, so anyone could move it and
  shut the demo's own door. `POST /auth/sign-in/email` keeps working: the demo
  account below is the only way in.

The comparison is exact: `True`, `1`, or a value with a trailing space turns demo
mode off. Leave `RUN_MIGRATIONS` at its default `true` on a fresh volume — the
seed needs the schema the migrations apply.

`DEMO_RESET_TTL` and `DEMO_RESET_MIN_INTERVAL` are counts of seconds, not
milliseconds and not durations like `24h`: `DEMO_RESET_TTL=3600` makes a demo left
alone for an hour come back fresh, `DEMO_RESET_MIN_INTERVAL=60` lets the button be
pressed once a minute. Both have defaults (24 h and 5 min) and both ignore a value
that is not a whole positive number.

### The Reset

A demo instance repairs itself. The panel carries **Réinitialiser la démo**, the age
of the last Reset, and the sentence saying what a Reset erases; the visitor is told
before pressing it, not after.

- **What it restores.** Every Demo account's name and the published password, then
  the dataset exactly as it was seeded, written through the application's own use
  cases so the Balances re-derive. It ends with one real server-side sign-in, so a
  Reset that cannot restore the published password fails loudly instead of serving a
  demo nobody can enter.
- **What it erases.** Every Demo Group and everything hanging off it, by cascade —
  including rows a real User wrote into one, and that User's seat there. The demo is a
  property of the container, not of the contents.
- **What it leaves alone.** A real User's own Groups, their name, their seats
  elsewhere and their session.
- **When it runs.** Nothing schedules it. The first request that notices the demo is
  older than `DEMO_RESET_TTL` runs the Reset before answering, once, even if two
  requests arrive together. The last Reset instant lives in the process's memory, so a
  restart seeds an empty volume and never resets a populated demo; a restart also
  starts the age over. One Reset at a time, always.
- **When it refuses.** A press inside `DEMO_RESET_MIN_INTERVAL` answers `409` with
  `lastResetAt` and `retryAt`, so the panel can say when to try again instead of
  leaving a dead button. It is not a `429`: nothing was rate limited, the demo's state
  refused the request.

The seed runs only while the `user` table is empty, and it is the same code path
as `bun run seed:demo`. A seed that fails takes the API process down instead of
serving a half-built demo, so the restart policy retries it; see
[Remove the demo dataset](#remove-the-demo-dataset) when it keeps failing.

| Item     | Demo value                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------- |
| Accounts | `lea@ardoise.test` and `bob@ardoise.test`                                                         |
| Password | `ardoise-demo`, both accounts                                                                     |
| Group    | `Démo Ardoise`, both accounts as Members                                                          |
| Invite   | `https://<hostname>/invites/ardoise-demo-invite`                                                  |
| Expenses | `Courses` 30,00 € paid by Léa, `Essence` 20,00 € paid by Bob — each split between the two Members |
| Service  | `Bricolage` 20,00 € provided by Léa, split between the two Members                                |
| Payback  | Bob pays Léa 5,00 €                                                                               |
| Balances | Léa **+10,00 €**, Bob **−10,00 €**                                                                |

Every seeded row is dated 2026-01-01. The API stores whole cents; the app displays
euros, so the table above is what a browser shows.

The flow the dataset exists to verify:

1. Sign in as `lea@ardoise.test`.
2. The Groups list shows `Démo Ardoise`; open it and read the slate: two Expenses,
   one Service, one Payback, and the Balances above — Léa is owed 10,00 €.
3. Copy the Group's Invite link, then sign out.
4. Paste the link — `/invites/ardoise-demo-invite` — into the address bar: the
   Invite page opens while signed out.
5. Registration is refused on a demo instance, so playing the Invite by hand needs
   the flag turned off first: register a second account from that page, then press
   **Rejoindre le Groupe**. Registration alone does not join — the button is the
   join — so the account becomes a Member of `Démo Ardoise` only once it is
   pressed.

The same seed runs by hand against a local database: from `apps/api`, run
`DEMO_MODE=true bun run seed:demo`. It targets the database the local API serves —
`DATABASE_URL` from the environment (bun loads `apps/api/.env` when you have one)
or the repo-relative `prisma/dev.db` otherwise — and prints whether it seeded the
dataset or skipped it. Booting the local API with `DEMO_MODE=true` seeds the same
dataset, so the command is only for a database no API has served yet.

Turning `DEMO_MODE` off hands the app back exactly as it is on an instance that
never had it: registration and the password change answer again, and the seeded
dataset stays where it is.

## Remove the demo dataset

A demo dataset is easy to remove and, on a demo instance, meant to stay: the seed
writes the only account that can sign in. Turning `DEMO_MODE` off stops the boot
seed from running again and hands back the full auth surface, but it removes
nothing already written: the two accounts keep the password published above, and
the Group keeps its known Invite secret, so anyone who has read this runbook can
sign in and join. Tear the data down once the deployment stops being a demo.

On a demo instance, press **Réinitialiser la démo** once before tearing anything
down: the Reset erases every Demo Group and everything hanging off them, so only
the demo accounts are left to remove below.

- **A stack that holds no real data yet** — the usual case, where the dataset was
  the first thing on the volume: stop the stack, delete its volume (Docker
  registers it as `<stack-name>_data`), remove the `DEMO_MODE` variable, and
  redeploy. The API migrates the fresh volume on boot and serves an empty Ardoise.
- **A stack that already holds real data**: stop the stack and delete the two
  Users and the Group with any SQLite client against the volume:

  ```sql
  PRAGMA foreign_keys = ON;
  DELETE FROM user WHERE email IN ('lea@ardoise.test', 'bob@ardoise.test');
  DELETE FROM "group" WHERE inviteSecret = 'ardoise-demo-invite';
  ```

  The schema cascades: each User takes their Sessions, Accounts and Member seats,
  and the Group takes its Members, Expenses, Services and Paybacks. SQLite
  enforces that per connection and leaves it off by default, so the `PRAGMA` is
  load-bearing — without it the two `DELETE`s drop the rows they name and leave
  everything hanging off them behind. Leave the stack stopped until the volume is
  clean, then redeploy.

The seed writes its rows one use case at a time, so a boot killed partway through
leaves half a dataset. The next boot then refuses to serve it: the API logs
`The demo dataset is half-seeded: …`, exits non-zero, and the restart policy
retries it. Reset the volume as above — the demo Group may not exist yet, so the
`user` delete is the load-bearing one — and boot again.

## Update

1. Push to `main`. CI builds and publishes the new `sha-<hash>` images; `prod`
   and `latest` belong to the commit that is newest on `main`, so a push that a
   later one supersedes during its checks publishes its own `sha-<hash>` alone
   and leaves `prod` to that later run.
2. Wait for that commit's **Build and Push Docker Images** run to finish
   successfully. The publish is asynchronous and the redeploy below re-pulls
   `prod`: starting it while the run is still going pulls the previous images
   and keeps the previous commit serving.
3. In Arcane, open the stack and redeploy it **with the image re-pull**:
   Arcane's _Re-pull image and redeploy_. A plain redeploy reuses the `prod`
   image already on the host and keeps the previous commit serving. The API
   applies any pending migration before serving, and the web container serves
   the new build.

The data stays: it lives on the stack's `data` volume, not in the container.

Keep `RUN_MIGRATIONS` at `true` — its default, so it can be left unset — for any
release that carries a migration. Set it to `false` only once a release is stable
and carries no migration: with the toggle off the container skips
`prisma migrate deploy` entirely, so the API boots against the schema the volume
already holds and the release looks healthy until it fails at request time
instead of at boot.

You can pin a release by editing the `image:` lines to the `sha-<hash>` tag
from the CI run that built it; that is also how you tell two builds apart.

## Roll back

Re-pin the previous `sha-<hash>` tag on both `image:` lines in the stack and
redeploy with the image re-pull. That restores the previous code but not the
previous schema: a migration already applied to the volume stays applied.

## Recover the volume

The database is the stack's `data` volume — Docker registers it as
`<stack-name>_data` — mounted at `/data`. Ardoise ships no backup or restore
tooling and documents no procedure: recovering the volume (for example after a
failed migration, or onto a fresh server) is done with your own backup tooling,
restoring the volume before the stack serves traffic. Restoring the volume brings
back Groups, Invites, Expenses, Services and Paybacks; Balances re-derive from
the restored records.
