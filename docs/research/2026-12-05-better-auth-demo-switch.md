# Can a demo instance switch identity?

Research note for the demo-instance design. The four mechanism claims behind that design
were inferred by reading the code. This note settles them against the installed
`better-auth` 1.6.29 source, its public documentation, and where cheap, by executing it.

Version pin: `better-auth@1.6.29`, resolved from `apps/api/node_modules/better-auth`
(`package.json: "version": "1.6.29"`). Every `dist/...` path below is relative to that
package. The docs site now publishes 1.7.29; where it disagrees with 1.6.29, the source
wins and this note says so.

## Verdicts

| Claim                                                                                                               | Verdict                        | Consequence for the design                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. `/auth/*` exposes the whole surface, and a visitor with the public password cannot lock the identity-switch door | **refuted**                    | `POST /auth/change-password` is reachable and a visitor holding the demo password can move it, permanently closing `signInEmail` for the scripted identity. The demo must disable that path (`disabledPaths`) and must not leave `/auth/sign-up/email` open. |
| 2. `signInEmail` can run server-side and yield a relayable `Set-Cookie`                                             | **confirmed**                  | `auth.api.signInEmail({ body, returnHeaders: true })` returns `{ headers, response }`; relaying that one `Set-Cookie` value authenticates the browser fully. One cookie, no side cookies.                                                                    |
| 3. The demo password hash can be restored with `hashPassword`                                                       | **confirmed, with a trap**     | `hashPassword`/`verifyPassword` are exported and interoperable, but no `auth.api` sets a password without a session. Restoring means writing `account.password` directly, and the hash format is `salt:key` scrypt hex.                                      |
| 4. A Group `id` must be forced to a deterministic value                                                             | **refuted (no change needed)** | The Prisma schema has no default, the adapter writes `group.id`, and the entity is mutable. Assign `group.id` after `groupCreate`, exactly as `seedDemoData` already does for `inviteSecret`. No entity, adapter or schema change.                           |

## Claim 1 — What `/auth/*` actually exposes

`apps/api/src/createApp.ts:47` mounts `.on(['POST', 'GET'], '/auth/*', c => auth.handler(c.req.raw))`,
and `apps/api/src/shared/infrastructure/auth.adapter.ts:8` sets `basePath: '/auth'`. The
options in that file are `emailAndPassword: { enabled: true }` (line 11), a `trustedOrigins`
list and nothing else — no `plugins`, no `user`, no `rateLimit`, no `disabledPaths`.

The route table is fixed, not conditional. `dist/api/index.mjs:113-141`
(`getEndpoints(ctx, options)`) registers every endpoint unconditionally, then spreads
`...pluginEndpoints` (empty here, since no plugin is configured):

`/sign-in/social`, `/callback/:id`, `/get-session`, `/sign-out`, `/sign-up/email`,
`/sign-in/email`, `/reset-password`, `/verify-password`, `/verify-email`,
`/send-verification-email`, `/change-email`, `/change-password`, _(setPassword, see
claim 3)_, `/update-session`, `/update-user`, `/delete-user`, `/request-password-reset`,
`/reset-password/:token`, `/list-sessions`, `/revoke-session`, `/revoke-sessions`,
`/revoke-other-sessions`, `/link-social`, `/list-accounts`, `/delete-user/callback`,
`/unlink-account`, `/refresh-token`, `/get-access-token`, `/account-info`, `/ok`,
`/error`.

So the answer to "email+password only, or more?" is: **everything the core ships**, not a
reduced set. Each endpoint then carries its own runtime gate and middleware.

**`/change-password` is reachable and dangerous.** `dist/api/routes/update-user.mjs:75`
(`changePassword`) is guarded by `use: [sensitiveSessionMiddleware]` (line 93), and
`sensitiveSessionMiddleware` (`dist/api/routes/session.mjs:331`) only demands a valid
session — re-read authoritatively, cookie cache bypassed via
`getAuthoritativeSessionFromCtx` at line 311. The handler additionally requires
`currentPassword` in the body and verifies it. The demo password is public, so
`currentPassword` is not a secret:

```
changePassword: SUCCEEDED (visitor with the public password can move it)
signInEmail with the old demo password -> closed: UNAUTHORIZED INVALID_EMAIL_OR_PASSWORD
```

(Executed, see Appendix. The visitor changed it, then the demo password no longer signed
in.)

That is the door the design assumed was closed. It is not. The design must disable the
path. `dist/api/index.mjs:164-166` shows the mechanism: the router's `onRequest` reads
`ctx.options.disabledPaths` and returns `404` for a match. `disabledPaths` is a documented
option (`@better-auth/core` `dist/types/init-options.d.mts:1396`, "Paths you want to
disable"). Verified:

```
HTTP POST /auth/change-password -> 404 Not Found        (with disabledPaths: ['/change-password'])
HTTP POST /auth/sign-up/email   -> 404 Not Found        (with disabledPaths: ['/sign-up/email'])
HTTP POST /auth/sign-in/email   -> 200 {"redirect":false,"token":"…"}
```

Important asymmetry: `disabledPaths` is consulted **only** by the HTTP router's
`onRequest`. A direct `auth.api.*` call never passes through it — `toAuthEndpoints`
(`dist/api/to-auth-endpoints.mjs`) and `dispatchAuthEndpoint`
(`dist/api/dispatch.mjs:184`) go straight to the endpoint. That is convenient: the demo's
own server-side `signInEmail` keeps working while the browser-visible `/change-password`
is gone.

**`/sign-up/email` is reachable, with no guard but `disableSignUp`.** `dist/api/routes/sign-up.mjs:22`
(`signUpEmail`) rejects only when `emailAndPassword.enabled` is false or
`emailAndPassword.disableSignUp` is true. Neither applies here, so the public demo would
be an open account factory: each bogus email is a `user` row plus a `credential` account
row, and `signUpEmail` also auto-signs-in by default (`autoSignIn !== false`). If the demo
leaves it on, the reset loop has to delete rows faster than strangers create them.
Disabling it costs nothing if the identity switch is server-driven.

**`/delete-user` is disabled by default — the design's worry was misplaced.**
`dist/api/routes/update-user.mjs:229` registers the endpoint, but the handler refuses
unless `options.user?.deleteUser?.enabled` is truthy (line 289:
`"Delete user is disabled. Enable it in the options"`). The repo sets no `user` options, so
it throws `NOT_FOUND`. Verified: `deleteUser failed: NOT_FOUND`. Even when enabled it needs
`use: [sensitiveSessionMiddleware]` plus either the password or a session younger than
`freshAge`. A demo visitor therefore cannot delete the account.

Two adjacent levers, checked and closed:

- **`/change-email`** is likewise disabled by default. Verified: `CHANGE_EMAIL_DISABLED`
  (`dist/api/routes/update-user.mjs:400`; the handler requires
  `options.user.changeEmail.enabled`).
- **`/unlink-account`** refuses to drop the last credential account. Verified:
  `FAILED_TO_UNLINK_LAST_ACCOUNT`, and `signInEmail` still worked afterwards.
- **`/revoke-sessions`** works (it is the visitor's own session) and only logs out the
  visitor. Harmless.
- **`/update-user`** works and can rename the visitor's display name. Harmless for
  `signInEmail`, but it does mean a visitor can rename a seeded Member in the Slate, and
  the next reset has to restore the name.

So: for the door to stay open, exactly one thing must change — disable
`/change-password`, and decide about `/sign-up/email` separately.

## Claim 2 — Server-side `signInEmail` and the relayed cookie

`dist/api/routes/sign-in.mjs:212` defines `signInEmail` (`POST /sign-in/email`,
`use: [formCsrfMiddleware]`, `cloneRequest: true`). The middleware returns immediately when
`ctx.request` is absent (`dist/api/middlewares/origin-check.mjs:119-121`), so a plain
server-side call with no `request` skips CSRF entirely. The handler verifies the password
against `account.password` for the `credential` provider, creates a session through
`internalAdapter.createSession`, calls `setSessionCookie`, and returns
`{ redirect, token, url, user }` — verified: `keys: ["redirect","token","url","user"]`.
That default return includes the raw session token, which is **not** enough to authenticate
a browser: the cookie value is a signed value, `token.signature`, not the token.

Both relay mechanisms work, and both are documented
(https://better-auth.com/docs/concepts/api, "Getting headers and Response Object"):

```ts
// Option A — headers in, Set-Cookie out. Use getSetCookie() if you ever expect more than one.
const { headers, response } = await auth.api.signInEmail({
  body: { email, password },
  returnHeaders: true
})
const setCookie = headers.getSetCookie() // e.g. ['__Secure-better-auth.session_token=…; Max-Age=604800; …']
return c.body(null, 204, { 'set-cookie': setCookie })

// Option B — a full Response, relay its set-cookie the same way.
const res = await auth.api.signInEmail({ body: { email, password }, asResponse: true })
```

`returnHeaders` and `asResponse` are handled in `dist/api/dispatch.mjs:220-260`; the
returned shape is `{ headers, response }` (`headers` is a `Headers`). Both were verified
to produce the same single cookie.

Cookie shape, from `dist/cookies/index.mjs`:

- **Name**: `createCookieGetter` (line 18) builds `${prefix}.${cookieName}` with prefix
  `better-auth` by default, and prepends `__Secure-` when `secureCookiePrefix` is truthy.
  Line 21 decides that from, in order: `advanced.useSecureCookies`, then a dynamic
  `baseURL` protocol, then — for a string `baseURL` as here — **whether `baseURL` starts
  with `https://`**, and only then `isProduction`. The repo's `baseURL` is
  `process.env.BETTER_AUTH_URL`, so a deployment with `BETTER_AUTH_URL=https://host` gets
  `__Secure-better-auth.session_token` with `Secure` even though `NODE_ENV` is unset in the
  image (`docker/Dockerfile.api` sets only `PORT`). Verified:

  ```
  http://localhost:3000      => better-auth.session_token=…; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
  https://ardoise.example.com => __Secure-better-auth.session_token=…; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax
  ```

  The docs (https://better-auth.com/docs/concepts/cookies) say "cookies are secure only
  when the server is running in production mode". That is imprecise for 1.6.29: with a
  string `baseURL`, the scheme decides. Sources disagree; the source wins.

- **Attributes**: `path: "/"`, `httpOnly: true`, `sameSite: "lax"`, `secure` when
  prefixed. **Note for the relay**: the API and the web share one origin (ADR 0008), so
  `path=/` and `sameSite=lax` are fine with no `domain`. Relaying the whole header value —
  not just `name=value` — keeps `Max-Age`, `HttpOnly` and `SameSite`; dropping them
  silently produces a session cookie that dies with the tab.

- **Expiry**: `setSessionCookie` (line 122) sets `maxAge` to `sessionConfig.expiresIn`,
  default 7 days (verified `Max-Age=604800`, session row `expiresAt` 2026-12-12 for a
  2026-12-05 creation). `rememberMe: false` in the body yields no `Max-Age` plus a stored
  session of 24 h and a `dont_remember` cookie — worth considering for a demo, since it
  bounds the session row's life.

- **Is one cookie enough?** Yes. `session_data` only exists when `session.cookieCache` is
  enabled (docs, "Cookies": "The `session_data` cookie is only present when
  `session.cookieCache` is enabled"), and this config does not enable it. Verified: the
  relayed cookie was the only one set, and

  ```
  getSession via relayed cookie -> lea@ardoise.test anQVS1AUBQA7vPCjBMBLEtuqwAQ8EiHK
  ```

  A browser holding only `better-auth.session_token` is fully authenticated. `getSessionCookie`
  (`dist/cookies/index.mjs:211`) looks up `__Secure-<name>` then `<name>`, so a relay across
  an http/https boundary still resolves.

One side effect worth naming: every switch mints a new `session` row
(`internalAdapter.createSession`) and 1.6.29 ships no sweeper. A visitor clicking through
five identities leaves five rows; the reset script should clear the `session` table, and
the design should not mistake "expired" for "gone".

## Claim 3 — Restoring the password hash

`better-auth/crypto` re-exports both functions (`dist/crypto/index.d.mts`, and
`dist/crypto/password.mjs`):

```ts
declare const hashPassword: (password: string) => Promise<string>
declare const verifyPassword: (input: { hash: string; password: string }) => Promise<boolean>
```

The scheme, at `@better-auth/utils@0.4.2` `dist/password.node.mjs` (selected by the `node`
export condition, which Bun satisfies):

- `scrypt`, `N = 16384`, `r = 16`, `p = 1`, `dkLen = 64`, `maxmem = 128·N·r·2`.
- salt: 16 random bytes, hex-encoded (32 chars).
- storage format: `` `${salt}:${key.toString('hex')}` `` — 32 hex chars, colon, 128 hex
  chars.
- the password is `normalize("NFKC")`-ed before hashing.
- `verifyPassword` splits on `:`, throws `Invalid password hash` if either side is empty,
  and compares hex strings with `===` (not constant-time).

Verified round trip — and the interoperability that matters:

```
hash: 474d10874e2a213919f1e35a6b9bb2f3:cbd3989d…a66ad31
format segments: 2 saltLen: 32
verifyPassword(hash, pw)    = true
verifyPassword(hash, wrong) = false
deterministic? false
```

and, crucially, a hash written into `account.password` out of band is accepted by the real
sign-in path:

```
3. non-session password restore: update account.password directly
sign-in OK with an out-of-band hash
```

So the plan of "restore a stored hash" is sound. Two details: the hash is salted, so a
restore is a write of the exact stored string, not a re-derivation (or just re-hash the
known password each reset — same effect, one line, no stored constant); and if a future
config overrides `emailAndPassword.password.hash/verify`, the demo's restore must use the
same override.

**The trap: there is no session-free set-password API in 1.6.29.** Enumerated from
`Object.keys(auth.api)`:

```
accountInfo, callbackOAuth, changeEmail, changePassword, deleteUser, deleteUserCallback,
error, getAccessToken, getSession, linkSocialAccount, listSessions, listUserAccounts, ok,
refreshToken, requestPasswordReset, requestPasswordResetCallback, resetPassword,
revokeOtherSessions, revokeSession, revokeSessions, sendVerificationEmail, setPassword,
signInEmail, signInSocial, signOut, signUpEmail, unlinkAccount, updateSession, updateUser,
verifyEmail, verifyPassword
```

`setPassword` looks like the answer and is not: `dist/api/routes/update-user.mjs:195` is
`createAuthEndpoint.serverOnly(...)` — server-only routing, but still
`use: [sensitiveSessionMiddleware]` (line 202), so it needs a session cookie, and the
handler throws `PASSWORD_ALREADY_SET` when a credential account with a password already
exists. It can only add a first password to a passwordless account. Verified:
`setPassword -> UNAUTHORIZED UNAUTHORIZED` (no headers). `changePassword` needs a session
_and_ the current password. `resetPassword` needs a reset token from
`requestPasswordReset`, i.e. an email sender the demo does not have.

The docs agree and offer nothing more (https://better-auth.com/docs/authentication/email-password,
"Update password": only `change-password`, "This endpoint requires session cookies"). So:

> The only non-session path to a user's password in 1.6.29 is writing
> `account.password` yourself. The column is a plain `String?` in
> `apps/api/prisma/schema.prisma` (`model Account`, `password String?`), and better-auth
> reads it as an opaque `hashPassword` string. A row written with the wrong format is not
> rejected on write — it fails at the next `signInEmail` as `INVALID_EMAIL_OR_PASSWORD`,
> which is indistinguishable from a wrong password. Store `salt:key` hex, or re-hash.

The design is therefore also coupled to better-auth's hash format. If a future version
changes the scheme, or a deployment overrides `password.verify`, the reset script silently
stops working, and the symptom is "the demo password is wrong" rather than an error. Cheapest
guard: after the reset, perform one real `signInEmail` in the same script and fail loudly
if it does not succeed.

## Claim 4 — A deterministic Group `id`

The id is minted inside the domain, and nothing else needs to change.

- **Entity**: `apps/api/src/groups/domain/group.entity.ts:12` — `id: crypto.randomUUID()`
  inside `groupCreate`. The type (line 4) has plain mutable properties, no `readonly`.
- **Use case**: `apps/api/src/groups/application/createGroup.uc.ts:7` builds the aggregate
  with `groupCreate(...)` and never sees an id.
- **Adapter**: `apps/api/src/groups/infrastructure/prismaGroup.adapter.ts` — `save` looks
  up `where: { id: group.id }` (line 10) and creates with `id: group.id` (line 16). The id
  is the caller's.
- **Schema**: `apps/api/prisma/schema.prisma:74` — `id String @id`, **no `@default(...)`**.
  Prisma will not invent one; it would reject a missing id.

So of the three candidate changes — entity factory accepting an id, adapter accepting an
id, schema default removal — **none is required**. The natural change is to let
`groupCreate` take an optional id:

```ts
export const groupCreate = (name: GroupName, creator: Member, id = crypto.randomUUID()): Group => ({
  id,
  name,
  members: [creator],
  inviteSecret: crypto.randomUUID()
})
```

or, needing no domain edit at all, assign after the fact:

```ts
const group = groupCreate(groupNameFrom(DEMO_GROUP_NAME), memberOf(lea.id, lea.name))
group.id = DEMO_GROUP_ID
group.inviteSecret = DEMO_INVITE_SECRET
```

The second form is not a hack invented here: `apps/api/src/shared/application/seedDemoData.uc.ts:88`
already does exactly this for `inviteSecret`, with a comment explaining why ("the adapter
persists a secret only when it creates the Group"). The same reasoning covers `id`.

Nothing downstream constrains the value: `/groups/:id` is read with
`c.req.param('id')` and passed straight to the use cases
(`apps/api/src/groups/presentation/groups.routes.ts:24-30`), with no UUID validation
anywhere, and `group.entity.spec.ts:14` only asserts `expect.any(String)`.

The Member rows are a different matter and worth stating: `Member` has no id of its own
(`memberOf(userId, name)`), the Prisma `Member.id` is a second `crypto.randomUUID()` inside
the adapter, and `Member.userId` is a better-auth user id — a 32-character random string
(`anQVS1AUBQA7vPCjBMBLEtuqwAQ8EiHK` in the probe). Deterministic `/groups/<id>` links need
only the Group id; deterministic _Member_ ids would mean forcing better-auth's user ids too,
which is a much larger change and unnecessary for shareable links.

## Corrections to the handoff

1. **"A visitor cannot lock the identity-switch door" is false.** `POST /auth/change-password`
   is mounted and a session plus the public current password is all it needs. The demo must
   add `disabledPaths: ['/change-password']` (verified `404`) — and that setting only covers
   the HTTP surface, which is what the browser can reach.
2. **`deleteUser` is off by default in 1.6.29, not on.** The endpoint exists in the route
   table but the handler checks `options.user.deleteUser.enabled` and throws `NOT_FOUND`.
   The design does not need to defend against account deletion.
3. **`/sign-up/email` is open** and auto-signs-in, creating a user plus a credential
   account per call. The reset loop's cleanliness depends on closing it.
4. **`disabledPaths` does not affect `auth.api.*`.** Any server-side call the demo makes
   keeps working after the HTTP route is 404'd. This is what makes the mitigation safe.
5. **There is no session-free set-password API.** `setPassword` is `serverOnly` but still
   session-bound and refuses an existing password; the only path is writing
   `account.password`. Restoring the password therefore pins the demo to better-auth's
   scrypt `salt:key` format.
6. **Claim 4 needs no code change at all.** Assigning `group.id` after `groupCreate`
   suffices, mirroring the existing `inviteSecret` assignment in `seedDemoData`.
7. **Rate limiting will not protect the demo, and must not be relied on.** See below.
8. **`signInEmail` without `headers` stores empty `ipAddress`/`userAgent`** on the session
   row (`internalAdapter.createSession`, `dist/db/internal-adapter.mjs:176-193`, reads
   `getCurrentAuthContext().headers`). Verified: `"ipAddress":"","userAgent":""`. Good for
   privacy; if the design wants visitor IPs it must pass the incoming headers explicitly,
   and then it inherits whatever the trusted-proxy config believes.

## Rate limiting, sessions and the admin plugin (side findings)

**Rate limiting is disabled in this deployment, by accident of `NODE_ENV`.** The defaults
are resolved once at context creation, `dist/context/create-context.mjs:171`:
`enabled: options.rateLimit?.enabled ?? isProduction`, `window: 10`, `max: 100`. And
`isProduction` (`@better-auth/core` `dist/env/env-impl.mjs`) is `NODE_ENV === "production"`,
captured at module load. `docker/Dockerfile.api` sets `PORT` and nothing else, so in the
container `NODE_ENV` is unset, `isProduction` is false, and the limiter is off — verified in
both http and https configurations: `{"enabled":false,"window":10,"max":100,"storage":"memory"}`.

Two consequences. First, a reset loop or a fresh visitor burst is not throttled, and neither
is the public `/auth/*` surface — the demo needs its own abuse story (or none, deliberately).
Second, a trap: if `NODE_ENV=production` is ever set for unrelated reasons, the special rules
in `dist/api/rate-limiter/index.mjs:370-383` activate — `/sign-in*`, `/sign-up*`,
`/change-password`, `/change-email` at **3 requests per 10 s per IP**. Everyone behind one
NAT (a demo shown in a room, a mobile carrier) would then share that budget. Do not set
`NODE_ENV=production` on the demo without deciding this.

Separately, the docs state plainly (https://better-auth.com/docs/concepts/rate-limit):
"Server-side requests made using auth.api aren't affected by rate limiting. Rate limits only
apply to client-initiated requests." Confirmed in source: `onRequestRateLimit` is called
only from `router`'s `onRequest` (`dist/api/index.mjs:168`), which `auth.api.*` never enters.
So a server-side identity switch is immune either way, while the browser hitting
`/auth/sign-in/email` directly would not be.

**Is there a first-class server-side "create a session for this user"?** No. `Object.keys(auth.api)`
above contains nothing of the kind, and `internalAdapter.createSession` is not part of the
public `api` surface (it is reachable in practice, but it is internal, takes an
`overrideAll` flag, and hands back a session that still needs `setSessionCookie` — which
needs an endpoint context). The honest list of options for a demo identity switch is three:

1. `auth.api.signInEmail({ ..., returnHeaders: true })` and relay the cookie — what the
   design proposes, confirmed above.
2. Mint a session token yourself and sign the cookie with `makeSignature` from
   `better-auth/crypto`, then set `better-auth.session_token` (or the `__Secure-` variant)
   to `token.signature`. Works, avoids the password entirely, but re-implements
   `setSessionCookie` and is pinned to the signing scheme.
3. The `admin` plugin's `auth.api.impersonateUser`.

On option 3, so its rejection can be stated accurately: `dist/plugins/admin/routes.mjs:557`
(`impersonateUser`, `POST /admin/impersonate-user`) is guarded by `adminMiddleware` — it
requires a **session cookie belonging to a user with the admin role** (`hasPermission({ …,
permissions: { user: ["impersonate"] } })`), and the docs confirm it
(https://better-auth.com/docs/plugins/admin, "Impersonate User": "This endpoint requires
session cookies", and "Before performing any admin operations, the user must be
authenticated with an admin account"). It creates the session with
`internalAdapter.createSession(targetUser.id, true, { impersonatedBy, expiresAt }, true)`,
defaulting to 1 h, and stashes the admin's own token in a `admin_session` cookie so
`stopImpersonating` can swap back. Requirements: the plugin adds `role`, `banned`,
`banReason`, `banExpires` to `user` and `impersonatedBy` to `session`
(`dist/plugins/admin/schema.mjs`) — four columns plus a migration — and an admin session
must exist, which on a public demo means a seeded admin whose cookie someone has to hold.
Its sibling endpoint `listUsers` (`dist/plugins/admin/routes.mjs:322`) is a user directory by
name or email, which ADR 0003 rules out outright. So the rejection is two-sided: the plugin
is heavier than the problem, and one of its endpoints contradicts a domain invariant. Note
the cost of rejecting it honestly: option 1 keeps the demo password in the request path,
where a visitor can move it unless `/change-password` is disabled — which is claim 1.

## Open / not verified

- **Nothing was run against this repo's database or its real `createAuth`.** The probes use
  an in-memory better-auth adapter on a scratch instance with the same options, so the
  `prismaAdapter` path and the actual `Account`/`Session` columns were not exercised. The
  existing `apps/api/src/shared/infrastructure/auth.adapter.spec.ts` already builds a real
  Prisma client on a temp SQLite file with the session migration and is the right seam to
  prove the relay end to end; that test does not exist yet.
- **`disabledPaths` was verified against `/change-password` and `/sign-up/email` only**, on
  the memory adapter. That the `prismaAdapter` behaves the same is a safe reading
  (`onRequest` runs before any adapter call) but was not executed.
- **The Reset of a _scheduled_ reset was not exercised.** Deletion order across `member`,
  `expense`, `service`, `payback` and the better-auth `session`/`account`/`user` rows,
  against SQLite foreign keys, is design work, not a better-auth question. `leave` in
  `prismaGroup.adapter.ts` already cascades a Group's members; nothing sweeps sessions.
- **Two versions in play.** The installed source is 1.6.29; better-auth.com now documents
  1.7.29. The claims above were checked in both where possible, and the source decided where
  they differed (the cookie-`Secure` rule). Whether any of this changes in 1.7.x was not
  researched — `package.json` pins `^1.6.29`, so an upgrade would re-open claim 1.
- **`getIp` and trusted proxies** were not inspected beyond noting that a server-side call
  without headers records no IP. How the Arcane stack terminates TLS and whether
  `advanced.ipAddress`/`trustedProxies` would need configuring is not settled here.
- **Docs URLs are the current site.** Pages cite section headings rather than anchors, since
  the docs are a moving target; the source paths and symbols in this note are the citable
  record for the version that runs.

## Appendix — verification log

Scratch directory `/tmp/bacheck` (a `node_modules` symlink to `apps/api/node_modules`), three
throwaway scripts. Nothing in the repository was modified, and no repo database was touched.

```bash
cd /tmp/bacheck && NODE_ENV=development bun run probe.ts
```

Reported: `better-auth` version `1.6.29`; the `hashPassword` round trip and format;
`signUpEmail` with no guard; `signInEmail` default return keys; `returnHeaders` returning
`{ headers, response }` with a single `Set-Cookie`; `asResponse` returning a `Response`;
`getSession` succeeding from the relayed cookie; **`changePassword` succeeding and closing
the door**; `deleteUser` failing with `NOT_FOUND`; `rateLimit` resolved to
`{"enabled":false,…}`; the session row with empty `ipAddress`/`userAgent`; sign-in succeeding
with an out-of-band hash; and the full `auth.api` key list.

```bash
cd /tmp/bacheck && NODE_ENV=development bun run probe2.ts
```

Reported: `changeEmail -> BAD_REQUEST CHANGE_EMAIL_DISABLED`; `unlinkAccount ->
FAILED_TO_UNLINK_LAST_ACCOUNT`; `setPassword -> UNAUTHORIZED`; `updateUser name ->
{"status":true}`; `revokeSessions` invalidating the relayed cookie.

```bash
cd /tmp/bacheck && NODE_ENV=development bun run probe3.ts
```

Reported: `404` for `/change-password` and `/sign-up/email` under `disabledPaths`, `200` for
`/sign-in/email`, and `auth.api.changePassword` still reaching the handler
(`PASSWORD_TOO_SHORT` for the short test password) — i.e. `disabledPaths` gates HTTP only.

```bash
cd /tmp/bacheck && NODE_ENV= bun run probe4.ts
```

Reported the cookie name/attributes for an http and an https `baseURL`, and
`rateLimit.enabled === false` in both, with `NODE_ENV` unset.
