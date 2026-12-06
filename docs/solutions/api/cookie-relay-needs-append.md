# Relaying a Set-Cookie means appending, and expecting more than one

## The problem

A sign-in answers more than one cookie. With `rememberMe: false` better-auth 1.6.29 sets
`better-auth.session_token` **and** `better-auth.dont_remember`; a remembered sign-in sets
the token with a `Max-Age`. Only `Headers.getSetCookie()` sees them apart — `get`, `forEach`
and `Object.fromEntries` join them on a comma into one mangled value, and Hono's
`c.header(name, value)` **sets** a header, so a second call replaces the first:

```ts
for (const cookie of cookies) c.header('set-cookie', cookie) // keeps the last one only
```

The symptom is quiet: the browser stores a session that works, or a `dont_remember` flag
without a session, depending on which cookie survived — and no test fails unless something
reads the header.

## The fix

Ask for the values one by one and append them, then answer with no body:

```ts
const { headers } = await auth.api.signInEmail({ body, returnHeaders: true })
// ...
for (const cookie of headers.getSetCookie()) {
  c.header('set-cookie', cookie, { append: true })
}
return c.body(null, 204)
```

Appending keeps the attributes of each cookie — `Path`, `HttpOnly`, `SameSite`, and the
`Max-Age` a remembered sign-in carries — which is what makes the relay authenticate the
browser exactly as the original response would have. Passing a `Headers` object to
`c.body(null, 204, headers)` is the same trap one layer down: Hono copies it entry by entry,
and iterating a `Headers` has already collapsed the set-cookie lines.

## Where it lives

- `apps/api/src/demo/presentation/demoSessions.routes.ts` — the append loop.
- `apps/api/src/demo/presentation/demoSessions.routes.spec.ts` — both cookie names, and the
  24-hour session row `rememberMe: false` writes.
- `apps/web/src/server/createWebApp.ts` — the same collapse, handled on the proxied
  response: a `Headers` copy, never a `forEach`.
