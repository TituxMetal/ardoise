# A demo instance is a door, not a bypass

Ardoise stays publicly reachable but should be drivable as a demo: a visitor clicks an
identity and becomes that **Member**, no credentials typed, over a dataset rich enough
to show the product and cheap enough to vandalise. Every obvious reading of "demo login"
fails somewhere. The passwordless switcher of the course repo grants nothing because that
repo has no authentication to bypass; here the same endpoint shape would create
privilege. better-auth's `admin` plugin needs a session cookie belonging to an admin, adds
a role the domain deliberately lacks, and ships `listUsers` — a user directory by name or
email, a frontal conflict with ADR 0003.

Three narrow locks make the demo, each guarding a different thing:

- **The identity switch is gated by data.** `/demo/*` resolves a target and accepts it only
  when it is a **Demo account** — gated on `User.isDemo`. With no demo account the
  allowlist is empty and the door opens on nothing, even if a flag is forgotten.
- **The reset is gated by config.** It is mounted only when `DEMO_MODE` is on, because the
  reset creates identities: it must refuse to create demo accounts on a non-demo instance.
- **The credential surface is gated by config too.** `disabledPaths` closes
  `/auth/change-password` — the lock on the switch door, whose key is published — and
  `/auth/sign-up/email`, an open account factory that creates a user plus a credential row
  and signs the caller in on every call.

The third lock is not optional and was found by reading the installed source rather than
the design: the demo password is public, `POST /auth/change-password` accepts it, and a
probe moved it — after which the demo's own sign-in answered `INVALID_EMAIL_OR_PASSWORD`.
A closed door that never reopens. `disabledPaths` is the right lever precisely because
1.6.29 consults it only in the HTTP router, never on a direct `auth.api.*` call, so the
browser loses the routes while the server keeps the ones the demo needs.

So the slogan has two halves: the **switch** is gated by data, and the **reset** and the
**credential surface** by config. Neither half alone is a demo instance.

**The switch itself.** `/demo/sessions` resolves a **Demo account** and then has the
server call better-auth's `signInEmail` with the internal demo password, relaying the
resulting `Set-Cookie` header verbatim. Real session, real signed cookie, real expiration
and revocation for free — and `requireSession` is untouched, so there is no second
identity source and no conditional branch anywhere in the authorization path.

Rejected, with why, so nobody re-litigates without new evidence: the **admin plugin**
(heavier than the problem, and `listUsers` contradicts invariant 4); **home-made session
minting** (`makeSignature` works, but it re-implements `setSessionCookie` on a surface
better-auth does not document — feasible and rejected, not impossible); **a client-side
switcher over the published credentials** (works, zero code, fails "no password typed");
**`X-Actor-Id` or a default identity without a session** (identity from the client kills
invariant 1); and **the rate limiter as an abuse story** (off by accident because the image
sets no `NODE_ENV`, never applied to `auth.api` calls, and a 3-per-10s budget per IP would
be shared by everyone behind one NAT).

Consequences:

- **The demo is a property of the container, not of the contents.** A **Group** created
  by a Demo account is a Demo Group, and a **Reset** deletes every one of them by cascade,
  including rows a real User wrote into it. A real User who joined one loses that seat. The
  demo panel says so; the model does not tag individual rows.
- **A boot seeds an empty volume; a Reset seeds any volume.** The boot fires with
  nobody in front of the screen, so it refuses a **User** table that already holds rows
  rather than mint published-password accounts on a guess; the Reset is a gesture by
  someone who read the panel's blast-radius sentence, so it creates any missing **Demo
  account** on a populated volume as on an empty one. What differs is consent, not the
  rule: the flag decides whether those Demo accounts may exist at all — none can be
  created without it, and on a populated volume the Reset is the act that creates them.
- **A Reset signs every demo visitor out, the one who pressed it included if they came
  in through a Demo account.** Sessions of real Users are untouched: the Reset deletes
  the sessions of Demo accounts only. An open tab would otherwise show a **Slate** that
  no longer exists, and landing back on the door is more honest than displaying stale
  rows. The panel says so before the press and reloads itself after it.
- **The reset is coupled to better-auth's hash format.** No session-free set-password API
  exists in 1.6.29, so restoring the demo password means writing `account.password` as
  `salt:key` scrypt hex. A wrong format is not rejected on write — it fails later as a
  wrong password. The reset therefore re-hashes the known password each run and then
  performs one real `signInEmail`, failing loudly if it does not succeed.
- **Sessions are bounded twice.** The switch sets `rememberMe: false` (24 h row, no
  `Max-Age` cookie), and the reset deletes only the sessions of Demo accounts — never the
  sessions of real Users.
- **The reset is lazy.** It is due when it is older than `DEMO_RESET_TTL`, and the first
  request that notices runs it, behind an in-memory mutex; the boot and the panel button
  are the same code path with the button held to its own shorter `DEMO_RESET_MIN_INTERVAL`,
  so a visitor cannot keep the demo empty by hammering it. There is no scheduler.
- **Demo days are relative to the last reset**, not fixed, so the demo never looks stale;
  the moment is injected into the use case rather than read from a clock inside it.
- **The demo's configuration is a parameter, read once.** `DEMO_MODE`, the two intervals
  and the clock are arguments of the app and the auth options, and the two entry points
  that need them — `main.ts` and the seed's `seed/main.ts` — are the only places that turn
  the environment into them. Other settings are read where
  they are used (`prisma.client.ts`, `auth.adapter.ts`, `seed/main.ts` read
  `process.env` too); what this rule forbids is a demo flag read deep inside a use case,
  because then testing demo mode means mutating the environment and neighbouring test
  files inherit the mutation.
- **`DEMO_MODE` absorbs `SEED_DEMO_DATA`.** One flag, one code path: `seedDemoData`
  becomes the "user table is empty" case of the reset, with the boot and the button as its
  two entry points. Two flags that both create public-password accounts is two ways to
  forget one.

Not verified: none of this ran against the repo's real `createAuth` or its `prismaAdapter`
— see `docs/research/2026-12-05-better-auth-demo-switch.md` for the probes and their
limits. `auth.adapter.spec.ts` is the seam that must prove the relay end to end.
