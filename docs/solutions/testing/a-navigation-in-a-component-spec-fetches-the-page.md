# A navigation in a component spec fetches the page

## The problem

happy-dom does not stub navigation. `location.assign`, `location.replace` and
`location.reload` all reach `BrowserFrameNavigator`, which loads the target document through
happy-dom's **own** `Fetch` — not the global `fetch` a spec stubs — so a component that
reloads the page after an action performs a real request the moment a spec clicks that
action:

```
GET http://localhost:3000/groups/g1 404 ()
```

The spec still passes, and the line it prints is the tell. Three outcomes, all bad: a dev
server on that port answers and the run depends on its state; nothing answers and the frame
loads a 404 document; the noise hides a genuine stray request next to it.

## The fix

Spy on the navigation and assert the destination it was handed:

```ts
const assign = vi.spyOn(window.location, 'assign')
await user.click(screen.getByRole('button', { name: 'Devenir Léa' }))
expect(assign).toHaveBeenCalledWith('/groups/g-demo?onglet=depenses')
```

The spy replaces the navigation, so no document is fetched, and the assertion is stronger
than "the URL did not change": it names the exact path **and** query string the component
kept. That is the observable behaviour — the visitor lands back on the page they left —
rather than the call that produced it.

`vi.restoreAllMocks()` in `afterEach` (or `assign.mockRestore()`) matters here: the spy sits
on `window.location`, which outlives a single test file's cleanup.

## Where it lives

- `apps/web/src/features/demo/components/DemoSwitch.spec.tsx` — the switch reloads the page
  it is on.
- `apps/web/src/features/demo/components/DemoPanel.spec.tsx`,
  `apps/web/src/features/session/components/SessionForms.spec.tsx` — the two surfaces that
  mount it.
- `apps/web/src/lib/router.spec.tsx` — the same family one step earlier: a link opened in a
  new page is stubbed with `stubPageOpenFetches`.
