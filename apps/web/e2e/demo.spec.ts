import { expect, request as playwrightRequest, test } from '@playwright/test'
import { addExpense, waitForApi } from './helpers'
import { demoWebOrigin } from './suite'

// The demo instance is a second server in `playwright.config.ts`, demo mode on, its
// own port and its own database. Nothing here registers: registration is closed by
// design, and the panel is the only door.
const origin = demoWebOrigin

const demoGroupPath = '/groups/demo-1-coloc'

test.describe('demo instance', () => {
  test.beforeAll(async () => {
    const api = await playwrightRequest.newContext({ baseURL: origin })
    await waitForApi(api)
    await api.dispose()
  })

  test('switches identity in place, then a Reset takes a write away', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: origin })
    const page = await context.newPage()

    // 0. The landing page advertises the one door that opens: sign-in.
    await page.goto('/')
    await expect(
      page.getByRole('heading', { name: 'Une ardoise partagée pour les comptes d’un Groupe' })
    ).toBeVisible()
    await expect(page.getByRole('link', { name: 'Entrer dans la démo' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Créer un compte' })).toHaveCount(0)

    await page.goto('/session')
    // Registration is closed on a demo instance: the card offers the switch instead.
    await expect(page.getByText('Entrer dans la démo')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Créer un compte' })).toHaveCount(0)

    // 1. Become a Demo account, one click, no password.
    await page.getByRole('button', { name: 'Devenir Léa' }).click()
    await expect(page.getByRole('heading', { name: 'Mes Groupes' })).toBeVisible()
    await expect(page.getByRole('complementary', { name: 'Démo' })).toContainText('Vous êtes Léa')

    // 2. A demo Group is reachable by its stable id. The panel links to it too, so
    // the walk goes through the page's own list.
    await page.getByRole('main').getByRole('link', { name: 'Coloc' }).click()
    await expect(page).toHaveURL(new RegExp(`${demoGroupPath}$`))
    await expect(page.getByRole('heading', { name: 'Coloc' })).toBeVisible()

    // 3. A switch from a deep link lands back on the exact same page, query string
    // included: the URL is carried over whole, not rebuilt from the route.
    await page.goto(`${demoGroupPath}?onglet=depenses`)
    await page.getByRole('button', { name: 'Devenir Bob' }).click()
    await expect(page).toHaveURL(new RegExp(`${demoGroupPath}\\?onglet=depenses$`))
    await expect(page.getByRole('complementary', { name: 'Démo' })).toContainText('Vous êtes Bob')

    // 4. Write into the demo, the way a visitor learns by breaking it. The panel
    // floats over the bottom-right corner of the content, so it is shrunk first —
    // the button that does it is part of the panel, not a test-only affordance.
    await page.getByRole('button', { name: 'Réduire la démo' }).click()
    await addExpense(page, 'Tacos', '12')
    await expect(page.getByText('Tacos', { exact: true })).toBeVisible()

    // 5. Press the Reset: the demo sessions go with the dataset, this visitor's
    // included, and the panel reloads the page itself rather than waiting for the
    // test to ask — so the sign-in card is what comes back.
    await page.getByRole('button', { name: 'Afficher la démo' }).click()
    await page.getByRole('button', { name: 'Réinitialiser la démo' }).click()
    await expect(page.getByText('Entrer dans la démo')).toBeVisible()

    // 6. The same link opens the same Group - query string and all - and the write is
    // gone: the URL a visitor was on is the URL they come back to.
    await page.getByRole('button', { name: 'Devenir Léa' }).click()
    await expect(page).toHaveURL(new RegExp(`${demoGroupPath}\\?onglet=depenses$`))
    await expect(page.getByRole('heading', { name: 'Coloc' })).toBeVisible()
    await expect(page.getByText('Courses', { exact: true })).toBeVisible()
    await expect(page.getByText('Tacos', { exact: true })).toHaveCount(0)

    await context.close()
  })

  test('a name lands on that Member’s own Groups, never on a Group they cannot open', async ({
    browser
  }) => {
    const context = await browser.newContext({ baseURL: origin })
    const page = await context.newPage()

    // Bureau belongs to Camille and Nino only: a Seat set the dataset keeps apart on
    // purpose, because two Members sharing every Group hides this whole failure mode.
    await page.goto('/session')
    await page.getByRole('button', { name: 'Devenir Camille' }).click()
    // The switch reloads the page it is on: wait for the session before walking on.
    await expect(page.getByRole('complementary', { name: 'Démo' })).toContainText(
      'Vous êtes Camille'
    )
    await page.goto('/groups/demo-4-bureau')
    await expect(page.getByRole('heading', { name: 'Bureau' })).toBeVisible()

    // 1. One click on another Member: the visitor lands on Léa's own Groups, not on a
    // Group page that answers "Groupe introuvable" - they clicked a person, not a Group.
    await page.getByRole('button', { name: 'Devenir Léa' }).click()
    await expect(page).toHaveURL(new RegExp(`${origin}/$`))
    await expect(page.getByRole('heading', { name: 'Mes Groupes' })).toBeVisible()
    const panel = page.getByRole('complementary', { name: 'Démo' })
    await expect(panel).toContainText('Vous êtes Léa')
    await expect(panel.getByRole('link', { name: 'Bureau' })).toHaveCount(0)
    await expect(panel.getByRole('link', { name: 'Coloc' })).toBeVisible()

    await context.close()
  })
})
