import { useState } from 'react'
import { Button } from '~ui'
import { signedEuros } from '~/lib/amounts'
import { errorMessage } from '~/lib/errorMessage'
import { resolvePath, type Route } from '~/lib/router'
import { demoClient } from '../api'
import type { DemoClient, DemoStatus } from '../types'

type Props = {
  /** The Demo accounts `/demo/status` answered: the one signal both surfaces read. */
  accounts: DemoStatus['accounts']
  client?: DemoClient
}

/** Where a switch lands when the Slate on screen is not the next Member's to open. */
const GROUPS_PATH = '/'

/**
 * Whether the route the visitor is on survives the switch. A Group page survives
 * only for a Member who holds a seat there: carrying `/groups/:id` over to an
 * account outside that Group reloads a page that answers "Groupe introuvable",
 * which reads as a broken Group rather than as a different point of view.
 */
const survivesSwitch = (route: Route, account: DemoStatus['accounts'][number] | undefined) =>
  route.name !== 'group' || (account?.groupIds.includes(route.id) ?? false)

/**
 * One click per Demo account: the whole switching surface, mounted by the panel
 * in the authenticated shell and by the sign-in card for a visitor who has not
 * signed in yet. It reads the accounts its caller already derived from
 * `/demo/status` — no second signal, no directory.
 *
 * After the server has relayed the session cookie the app has to re-read the
 * session, and a full load of the current URL is the one way to do that without
 * a second identity source. The pathname and the query string are handed to it
 * as they are, so the visitor lands on the exact page they left — unless the
 * Member they became cannot open it, in which case they land on their own Groups.
 */
export const DemoSwitch = ({ accounts, client = demoClient }: Props) => {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchTo = async (userId: string) => {
    setPending(true)
    setError(null)
    try {
      // One reading of the URL, taken before any await: the page the visitor asked to
      // keep is the one they were on when they clicked, not one they navigated to while
      // the sign-in was in flight. The route resolution and the destination both use it.
      const { pathname, search } = window.location
      const route = await resolvePath(pathname)
      await client.switch(userId)
      const destination = survivesSwitch(
        route,
        accounts.find(account => account.id === userId)
      )
        ? `${pathname}${search}`
        : GROUPS_PATH
      window.location.assign(destination)
    } catch (cause) {
      setError(errorMessage(cause, 'Le changement de compte a échoué'))
      setPending(false)
    }
  }

  // A demo instance whose user table was not empty at boot seeds nothing, so the
  // status answers with no Demo account and this surface would render a heading and
  // an empty promise. Say what happened instead of offering nothing to click.
  if (accounts.length === 0) {
    return (
      <p className="text-dim">
        Aucun compte de démonstration sur cette instance : le jeu de données n’a pas été créé, parce
        que la table des utilisateurs n’était pas vide au démarrage.
      </p>
    )
  }

  return (
    <div className="space-y-1">
      <ul className="space-y-1">
        {accounts.map(account => (
          <li key={account.id} className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              aria-label={`Devenir ${account.name}`}
              disabled={pending}
              onClick={() => void switchTo(account.id)}
            >
              {account.name}
            </Button>
            <span className={account.balance < 0 ? 'text-negative' : undefined}>
              {signedEuros(account.balance)}
            </span>
          </li>
        ))}
      </ul>
      {error === null ? null : (
        <p role="alert" className="text-negative">
          {error}
        </p>
      )}
    </div>
  )
}
