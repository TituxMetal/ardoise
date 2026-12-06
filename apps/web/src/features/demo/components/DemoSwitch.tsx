import { useState } from 'react'
import { Button } from '~ui'
import { signedEuros } from '~/lib/amounts'
import { errorMessage } from '~/lib/errorMessage'
import { demoClient } from '../api'
import type { DemoClient, DemoStatus } from '../types'

type Props = {
  /** The Demo accounts `/demo/status` answered: the one signal both surfaces read. */
  accounts: DemoStatus['accounts']
  client?: DemoClient
}

/**
 * One click per Demo account: the whole switching surface, mounted by the panel
 * in the authenticated shell and by the sign-in card for a visitor who has not
 * signed in yet. It reads the accounts its caller already derived from
 * `/demo/status` — no second signal, no directory.
 *
 * After the server has relayed the session cookie the app has to re-read the
 * session, and a full load of the current URL is the one way to do that without
 * a second identity source. The pathname and the query string are handed to it
 * as they are, so the visitor lands on the exact page they left.
 */
export const DemoSwitch = ({ accounts, client = demoClient }: Props) => {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchTo = async (userId: string) => {
    setPending(true)
    setError(null)
    try {
      await client.switch(userId)
      window.location.assign(`${window.location.pathname}${window.location.search}`)
    } catch (cause) {
      setError(errorMessage(cause, 'Le changement de compte a échoué'))
      setPending(false)
    }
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
