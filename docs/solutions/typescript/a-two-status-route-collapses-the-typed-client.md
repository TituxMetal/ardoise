# A two-status route collapses the typed client's bodies

## The problem

A Hono route that answers two different bodies with two different statuses types
fine on the server:

```ts
.post('/reset', async c => {
  if (refused) return c.json(refusal, 409)
  return c.json(await status(...))
})
```

The web client types the _whole route_ through `hc<AppType>`, and a union of two
responses does not survive as a union of bodies. Measured on the route the Reset
added:

```ts
type Reset = Awaited<ReturnType<ApiClient['demo']['reset']['$post']>>
type Status = Reset['status'] // ContentfulStatusCode, not 200 | 409
```

`InferResponseType<…, 409>` therefore returned the **success** body, and the
component that read `outcome.retryAt` from the refusal failed to compile with a
message naming `accounts`, `groups` and `lastResetAt` — the fields of the other
branch. `$get('/status')`, which answers one status, inferred perfectly.

## The fix

Take the refusal's body from the API's own DTO, type-only, through the `api/*`
alias the web already uses for API types:

```ts
import type { DemoResetRefusalDto } from 'api/demo/application'
export type DemoResetRefusal = DemoResetRefusalDto
```

One contract, no hand-written copy to drift, and the inference hole is bypassed at
the one place it exists. On the client side the body is read after a status check:

```ts
if (response.status === 409) {
  const refusal = (await response.json()) as DemoResetRefusal
  return { refused: true, ...refusal }
}
```

The success path keeps using `unwrap`, so it still infers from the route.

## Where it lives

- `apps/api/src/demo/presentation/demoReset.routes.ts` — the two-status route.
- `apps/api/src/demo/application/demoReset.dto.ts` — the refusal DTO the web names.
- `apps/web/src/features/demo/types/demo.types.ts` — the type-only import.
- `apps/web/src/features/demo/api/demo.client.ts` — the status check and the cast.

A single-status route needs none of this: keep the inferred type there.
