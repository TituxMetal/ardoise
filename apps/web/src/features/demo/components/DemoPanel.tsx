import { useEffect, useState } from 'react'
import { Button } from '~ui'
import { signedEuros } from '~/lib/amounts'
import { Link } from '~/lib/router'
import { demoClient } from '../api'
import type { DemoClient, DemoStatus } from '../types'

type Props = {
  /** The identity the open session carries, as the panel names it. */
  name: string
  client?: DemoClient
}

/**
 * The demo panel: a small floating box in the authenticated shell naming who the
 * visitor is, what each Demo account's derived Balance is, and which demo Groups
 * they can open. It reads `/demo/status` and nothing else, so a normal instance —
 * where that route answers 404 — renders nothing at all. Read-only for now: the
 * switch and the Reset come in their own slices.
 */
export const DemoPanel = ({ name, client = demoClient }: Props) => {
  const [status, setStatus] = useState<DemoStatus | null>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    let disposed = false
    client
      .status()
      .then(next => {
        if (!disposed) {
          setStatus(next)
        }
      })
      .catch(() => {
        // An instance that cannot answer the status route is not a demo instance.
        if (!disposed) {
          setStatus(null)
        }
      })
    return () => {
      disposed = true
    }
  }, [client])

  if (status === null) {
    return null
  }

  return (
    <aside
      aria-label="Démo"
      className="fixed bottom-4 right-4 z-30 w-72 rounded-xl border border-border bg-surface p-3 text-sm shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">Démo</p>
        <Button type="button" variant="secondary" onClick={() => setOpen(!open)}>
          {open ? 'Réduire la démo' : 'Afficher la démo'}
        </Button>
      </div>
      {open ? (
        <div className="mt-2 space-y-3">
          <p className="text-dim">Vous êtes {name}</p>
          <ul className="space-y-1">
            {status.accounts.map(account => (
              <li key={account.id} className="flex items-center justify-between gap-2">
                <span>{account.name}</span>
                <span className={account.balance < 0 ? 'text-negative' : undefined}>
                  {signedEuros(account.balance)}
                </span>
              </li>
            ))}
          </ul>
          <ul className="space-y-1">
            {status.groups.map(group => (
              <li key={group.id}>
                <Link to={`/groups/${group.id}`} className="text-dim hover:text-foreground">
                  {group.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </aside>
  )
}
