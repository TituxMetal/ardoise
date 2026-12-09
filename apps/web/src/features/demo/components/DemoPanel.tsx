import { useState } from 'react'
import { Button } from '~ui'
import { Link } from '~/lib/router'
import { demoClient } from '../api'
import { useDemoStatus } from '../hooks'
import type { DemoClient } from '../types'
import { DemoReset } from './DemoReset'
import { DemoSwitch } from './DemoSwitch'

type Props = {
  /** The identity the open session carries: the panel names it and filters by it. */
  session: { id: string; name: string }
  client?: DemoClient
}

/**
 * The demo panel: a small floating box in the authenticated shell naming who the
 * visitor is, what each Demo account's derived Balance is, and which demo Groups
 * they can open. It reads `/demo/status` and nothing else, so a normal instance —
 * where that route answers 404 — renders nothing at all. The switch and the Reset
 * each live in their own component; the panel owns the status they share.
 */
export const DemoPanel = ({ session, client = demoClient }: Props) => {
  // The panel renders from a status alone, so it stays away while the read is in
  // flight and on an instance that answers with no demo: `status` is that intersection.
  const { status, read } = useDemoStatus(client)
  const [open, setOpen] = useState(true)

  if (read.kind === 'unavailable') {
    return (
      <aside
        aria-label="Démo"
        className="fixed bottom-20 right-4 z-30 w-72 rounded-xl border border-border bg-surface p-3 text-sm shadow-lg md:bottom-4"
      >
        <p className="text-dim">
          La démo ne peut pas être restaurée pour le moment. Le reste d’Ardoise fonctionne.
        </p>
        {/* The API keeps the Reset reachable in this state on purpose: it is the one
            control that can repair a demo whose last attempt failed. */}
        <DemoReset lastResetAt={null} client={client} />
      </aside>
    )
  }

  if (status === null) {
    return null
  }

  // Only the Groups this identity holds a seat in: the panel is a set of doors, and
  // a door the open session cannot walk through answers "Groupe introuvable". A
  // session that is no Demo account — a real User on a demo instance — is offered
  // none, because the status knows no seat of theirs.
  const me = status.accounts.find(account => account.id === session.id)
  const groups = status.groups.filter(group => me?.groupIds.includes(group.id) ?? false)

  return (
    <aside
      aria-label="Démo"
      className="fixed bottom-20 right-4 z-30 w-72 rounded-xl border border-border bg-surface p-3 text-sm shadow-lg md:bottom-4"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">Démo</p>
        <Button type="button" variant="secondary" onClick={() => setOpen(!open)}>
          {open ? 'Réduire la démo' : 'Afficher la démo'}
        </Button>
      </div>
      {open ? (
        <div className="mt-2 space-y-3">
          <p className="text-dim">Vous êtes {session.name}</p>
          <DemoSwitch accounts={status.accounts} client={client} />
          <ul className="space-y-1">
            {groups.map(group => (
              <li key={group.id}>
                <Link to={`/groups/${group.id}`} className="text-dim hover:text-foreground">
                  {group.name}
                </Link>
              </li>
            ))}
          </ul>
          <DemoReset lastResetAt={status.lastResetAt} client={client} />
        </div>
      ) : null}
    </aside>
  )
}
