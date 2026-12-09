# Carrying the URL across an identity switch carries the new Member's seats too

## The problem

The demo switch is one click and a reload: the server relays the session cookie, then the
page loads the URL it was on. That is what makes exploring continuous — a visitor deep in
`/groups/demo-1-coloc?onglet=depenses` becomes Bob and stays there, filter and all.

The dataset, though, keeps Groups apart on purpose: `Bureau` holds Camille and Nino, and
Léa has no seat in it. Carrying `/groups/demo-4-bureau` over to Léa reloads a Slate she
cannot open, and the page answers `Groupe introuvable`. The visitor clicked a **person**,
and the app answered with a **broken Group** — the wrong noun, and an error where an
explanation belonged.

The same mistake has a second door: the panel linked every demo Group to every identity.
Clicking `Bureau` while Léa was the open session did exactly what switching did.

## The fix

Two rules, one source of truth:

1. The status carries the seats. `GET /demo/status` already reads every Demo Group with its
   `members` to derive each account's Balance; the same pass now records the ids of the
   Groups each account holds a seat in (`groupIds`), because the panel needs to know not
   only _how much_ an account is owed but _which doors open for it_.
2. A destination is offered only when the identity can walk through it.
   - `DemoSwitch` resolves the URL it is about to reload with the router's own
     `resolvePath` (exported for this), and keeps the page only when it is not a Group page
     or when the next account's `groupIds` contains that Group. Otherwise it lands on `/`,
     the next Member's own Groups.
   - `DemoPanel` links only the Groups of the open session's account, which is why the
     shell now hands the panel `{ id, name }` rather than a name: a name is renameable.

A session that is no Demo account — a real User on a demo instance — is offered no Group
link at all: the status knows no seat of theirs, and guessing would reopen the same hole.

## Where it lives

- `apps/api/src/demo/domain/demoAccounts.rule.ts` — Balance and seats derived in one pass.
- `apps/web/src/features/demo/components/DemoSwitch.tsx` — the destination decision.
- `apps/web/src/features/demo/components/DemoPanel.tsx` — the links, filtered by identity.
- `apps/web/src/lib/router.tsx` — `resolvePath` exported, so one reading of a path is in force.

## What proves it

- `DemoSwitch.spec.tsx` — a shared Group keeps the exact URL and query string; `Bureau`
  becomes `/` for Léa; `/profile` survives whatever the next Member sits in.
- `DemoPanel.spec.tsx` — Léa's list omits `Bureau`, Camille's includes it.
- `apps/web/e2e/demo.spec.ts` — Camille opens `Bureau`, clicks `Devenir Léa`, and lands on
  `Mes Groupes` with a panel that no longer offers `Bureau`.
