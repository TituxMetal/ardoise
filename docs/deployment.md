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
  empty. A second boot changes nothing, and this boot seed creates no account on a
  stack that already holds real Users: it refuses a populated `user` table rather
  than writing known-password identities into it. That promise covers the boot seed
  and nothing else — the gesture that does add them is described in
  [Turning the demo on for a volume that already holds data](#turning-the-demo-on-for-a-volume-that-already-holds-data).
- **A closed credential surface.** `POST /auth/sign-up/email` and
  `POST /auth/change-password` answer `404`. Registration would fill the database
  with strangers, and the demo password is published, so anyone could move it and
  shut the demo's own door. `POST /auth/sign-in/email` keeps working: the demo
  account below is the only way in.

The comparison is exact: `True`, `1`, or a value with a trailing space turns demo
mode off. Leave `RUN_MIGRATIONS` at its default `true` on a fresh volume — the
seed needs the schema the migrations apply.

### Turning the demo on for a volume that already holds data

A fresh volume is the easy case. A volume that has been serving a normal Ardoise is
not, and the instance will look broken if you skip this: `DEMO_MODE` comes up, the
panel renders, and there is nothing to click.

The demo columns arrive with a migration that defaults them to `false`, so every
User already in the table stays a real User. The boot seed refuses a `user` table
that is not empty, and `/demo/status` lists only accounts flagged `isDemo`, so a
populated volume gets a demo instance with no Demo account at all until you press the
Reset.

Two ways forward, both deliberate:

- **Keep the real Users** — the demo and the real app on one instance. Seed the
  dataset through the panel's own **Réinitialiser la démo**: it creates the five Demo
  accounts beside the real ones. Pressing it is the deliberate act, and the only one
  that creates them here. The boot seed refuses a populated `user` table and the
  button does not, because the two do not carry the same consent: the boot fires with
  nobody in front of the screen, while the button is pressed by someone who has just
  read the panel's sentence naming what a Reset erases. That difference is why one
  refuses and the other does not — a decision, not an oversight. Know what you are
  taking on: those five accounts carry the published password on a stack that holds
  real Users, and a Reset erases every Demo Group including rows a real User wrote
  into one. Check the seeding took:

  ```sql
  SELECT count(*) FILTER (WHERE "isDemo") AS demo, count(*) AS total FROM "user";
  ```

  Five `demo` rows and the rest untouched. A Reset that fails instead of creating them
  answers `503` on `/demo/status` and leaves the rest of the API serving; the cause is
  in the API log.

- **Give the demo its own volume** — nothing to migrate, and no real User can be
  affected by a Reset. This is what a public demo should do.

`DEMO_RESET_TTL` and `DEMO_RESET_MIN_INTERVAL` are counts of seconds, not
milliseconds and not durations like `24h`: `DEMO_RESET_TTL=3600` makes a demo left
alone for an hour come back fresh, `DEMO_RESET_MIN_INTERVAL=60` lets the button be
pressed once a minute. Both have defaults (24 h and 5 min) and both ignore a value
that is not a whole positive number.

### The Reset

A demo instance repairs itself. The panel carries **Réinitialiser la démo**, the age
of the last Reset, and the sentence naming what a Reset erases and who it signs out;
the visitor is told before pressing it, not after.

From a visitor's side, a Reset is a sign-out before it is a repair. Every visitor who
entered through a Demo account is signed out by it, the one who pressed included:
their session is gone by the time the answer comes back, so an open tab is left
showing a Slate that no longer exists, and the panel reloads into the sign-in card
rather than a page that cannot answer. A real User pressing on a shared volume keeps
their own session, because a Reset deletes the sessions of Demo accounts only. The
sign-out is part of what a Reset is, not a side effect of the order it does things in.

- **What it restores.** Every Demo account's name and the published password, then
  the dataset exactly as it was seeded, written through the application's own use
  cases so the Balances re-derive. It ends with one real server-side sign-in, so a
  Reset that cannot restore the published password fails loudly instead of serving a
  demo nobody can enter. That probe session is deleted straight after it, so a Reset
  leaves no session behind.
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
  leaving a dead button. The interval counts from the previous press, so a press that
  arrives at the moment the demo goes stale is answered, not refused: the request that
  noticed reset it first. It is not a `429`: nothing was rate limited, the demo's state
  refused the request.

The boot seed runs only while the `user` table is empty, and `bun run seed:demo` is
the same code path. Neither is how a populated volume gets its Demo accounts: the
Reset is the path that writes accounts onto a volume that already holds Users. A boot
seed that fails takes the API process down instead of serving a half-built demo, so
the restart policy retries it; see [Turn the demo off](#turn-the-demo-off) when it
keeps failing.

### The dataset

Five Demo accounts and four independent Groups. Each Group earns its place by one
invariant, and memberships cross them — Léa, Bob and Camille share three Groups,
Nino only two — so that a Balance visibly never crosses a Group. Every Balance
below is derived by the domain rules; nobody types one in.

| Group                                          | Members                      | What it holds                                                                                                                                              |
| ---------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Coloc` — `/groups/demo-1-coloc`               | Léa, Bob, Camille            | `Courses` 10,00 € paid by Léa, split three ways: **3,34 / 3,33 / 3,33** — the equal split and its leftover cent                                            |
| `Week-end` — `/groups/demo-2-week-end`         | Léa, Bob                     | `Gîte` 60,00 € and `Train` 20,00 € paid by Léa, `Ménage` 20,00 € provided by Bob, then Bob pays Léa 30,00 € — the Payback cap to the cent, landing at zero |
| `Anniversaire` — `/groups/demo-3-anniversaire` | Léa, Bob, Camille            | `Salle` 30,00 € and `Gâteau` 30,00 € — a Service beside an Expense of the same amount — plus `Boissons` 12,00 € and two partial Paybacks                   |
| `Bureau` — `/groups/demo-4-bureau`             | Camille, Nino, one free seat | `Café` 30,00 €, `Fournitures` 10,00 €, `Repassage` 20,00 €, and a partial Payback that leaves a Balance to read                                            |

| Item     | Demo value                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------- |
| Accounts | `lea@ardoise.test`, `bob@ardoise.test`, `camille@ardoise.test`, `nino@ardoise.test`, `mina@ardoise.test`      |
| Password | `ardoise-demo`, all five                                                                                      |
| Groups   | `Coloc`, `Week-end`, `Anniversaire`, `Bureau` — the ids above never change, so a shared link survives a Reset |
| Invite   | `https://<hostname>/invites/ardoise-demo-invite`, the free seat of `Bureau`                                   |
| Expenses | seven, listed Group by Group above                                                                            |
| Services | three: `Ménage`, `Gâteau`, `Repassage`                                                                        |
| Paybacks | four: three partial, one landing exactly at zero                                                              |
| Balances | Léa **+7,66 €**, Bob **−0,33 €**, Camille **−3,33 €**, Nino **−4,00 €**, Mina **0,00 €**                      |

The per-Group Balances those totals sum, which is where the rules are visible:

| Group          | Balances                                              |
| -------------- | ----------------------------------------------------- |
| `Coloc`        | Léa **+6,66 €**, Bob **−3,33 €**, Camille **−3,33 €** |
| `Week-end`     | Léa **0,00 €**, Bob **0,00 €**                        |
| `Anniversaire` | Léa **+1,00 €**, Bob **+3,00 €**, Camille **−4,00 €** |
| `Bureau`       | Camille **+4,00 €**, Nino **−4,00 €**                 |

`Mina` is a Member of no Group on purpose: she is the identity a visitor takes into
the free seat of `Bureau`, so nobody has to register to play the Invite flow. A
Balance is derived per Group and never crosses one, which is why the totals above
are a sum of independent Slates and not a second ledger.

Every seeded row is dated a whole number of days before the moment the dataset was
written — two days for the newest, five weeks for the oldest — so a Reset moves the
whole history with it and an untouched demo never looks like it comes from another
era. The API stores whole cents; the app displays euros, so the amounts above are
what a browser shows.

The flow the dataset exists to verify:

1. Open the site signed out: the sign-in card offers one click per Demo account.
   Click **Léa**; the page reloads as her, on the same URL.
2. `Coloc` shows `Courses` split 3,34 / 3,33 / 3,33.
3. `Week-end` is settled: the Payback takes Bob to exactly zero.
4. `Anniversaire` holds a Service and an Expense of the same amount, each crediting
   the Member who provided it or paid it.
5. Click **Mina** in the panel, open `/invites/ardoise-demo-invite`, and press
   **Rejoindre le Groupe**: she takes the free seat of `Bureau` without
   registering, and lands on a Slate where Nino still owes 4,00 € to Camille.
6. Press **Réinitialiser la démo**: the four Groups come back with the same ids,
   the same Slate, and days counted from that press.

The same seed runs by hand against a local database: from `apps/api`, run
`DEMO_MODE=true bun run seed:demo`. It targets the database the local API serves —
`DATABASE_URL` from the environment (bun loads `apps/api/.env` when you have one)
or the repo-relative `prisma/dev.db` otherwise — and prints whether it seeded the
dataset or skipped it. Booting the local API with `DEMO_MODE=true` seeds the same
dataset, so the command is only for a database no API has served yet.

## Turn the demo off

A demo instance is abandoned, not dismantled: turn the flag off and press the Reset.
Set `DEMO_MODE` to anything but the literal `true` — or remove it — and redeploy.
The boot seed stops running, registration and the password change answer again, the
panel disappears, and the app is the one it was before the flag was ever set.

Press **Réinitialiser la démo** once first, while the flag is still on. The Reset
erases every Demo Group and everything hanging off them — including rows a real User
wrote into one, and that User's seat there — and then writes the seeded dataset back.
It also signs out every visitor who entered through a Demo account — the one who
pressed included, if that is how they came in — so that what a visitor left behind,
and the session that would still show it, are both gone before the instance becomes a
normal one. A real User pressing keeps their own session.

What a Reset does not do is remove the demo identities. Turning the flag off leaves
two things behind: the five accounts, with the password published above, and the four
Demo Groups — and without the flag, `deleteDemo` is unreachable, so nothing will ever
sweep those Groups. Two shapes of stack, two ways to be rid of them:

- **No real data on the volume yet** — the usual case, where the dataset was the
  first thing written: stop the stack, delete its volume (Docker registers it as
  `<stack-name>_data`), and redeploy with `DEMO_MODE` gone. The API migrates the fresh
  volume on boot and serves an empty Ardoise.
- **Real data on the volume**: stop the stack and delete the five accounts with any
  SQLite client. The schema cascades, so each User takes their Sessions, Accounts and
  Member seats with them, and the Groups they created keep theirs:

  ```sql
  PRAGMA foreign_keys = ON;
  DELETE FROM "group" WHERE "isDemo" = 1;
  DELETE FROM "user" WHERE email IN (
    'lea@ardoise.test',
    'bob@ardoise.test',
    'camille@ardoise.test',
    'nino@ardoise.test',
    'mina@ardoise.test'
  );
  ```

  The Groups go first: they carry the published Invite link, so a Group left behind is
  a door into an instance that is no longer a demo. A real User's seat in one of them
  goes with it, as the panel's own sentence warns. SQLite enforces foreign keys per
  connection and leaves them off by default, so the `PRAGMA` is load-bearing: without
  it the `DELETE` drops the Users and leaves every Session, Account and seat behind.
  Leave the stack stopped until the volume is clean, then redeploy.

The seed writes its rows one use case at a time, so a boot killed partway through
leaves half a dataset. When the run died inside a Group, that Group's row exists
without its published Invite secret, and the next boot refuses to serve it: the API
logs `The demo dataset is half-seeded: …`, exits non-zero, and the restart policy
retries it. Delete the demo accounts as above and boot again.

A run killed before it wrote a single Group leaves only the accounts, which is the
state a visitor reaches by deleting all four Groups through the API. The API boots
either way, and the Reset writes the Groups back.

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
