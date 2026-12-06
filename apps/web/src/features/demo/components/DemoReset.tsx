import { useState } from 'react'
import { Button } from '~ui'
import { demoClient } from '../api'
import type { DemoClient, DemoStatus } from '../types'
import { resetAge } from '../utils'

type Props = {
  /** The instant of the last Reset as the panel read it, or null before the first. */
  lastResetAt: string | null
  /** Hands the freshly computed status back to the panel, so the age moves at once. */
  onReset: (status: DemoStatus) => void
  client?: DemoClient
}

const retryTime = (retryAt: string) =>
  new Date(retryAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/**
 * The Reset's corner of the demo panel: the button, the age of the last Reset, the
 * state of the wait, and the sentence naming the blast radius before anyone presses
 * it. A Reset erases every Demo Group, so a row a real User wrote into one goes with
 * it, and so does their seat there; the panel says that plainly rather than
 * surprising someone on another person's behalf.
 */
export const DemoReset = ({ lastResetAt, onReset, client = demoClient }: Props) => {
  const [pressing, setPressing] = useState(false)
  const [refusal, setRefusal] = useState<{ message: string; retryAt: string } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const age = resetAge(lastResetAt)

  const press = async () => {
    setPressing(true)
    setFailure(null)
    try {
      const outcome = await client.reset()
      if (outcome.refused) {
        setRefusal({ message: outcome.message, retryAt: outcome.retryAt })
        return
      }
      setRefusal(null)
      onReset(outcome.status)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Réinitialisation impossible')
    } finally {
      setPressing(false)
    }
  }

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <p className="text-dim">
        Réinitialiser efface tous les Groupes de démo, y compris les lignes qu’un vrai Utilisateur y
        a écrites, et sa place dans ce Groupe.
      </p>
      <p className="text-dim">
        {age === null
          ? 'Aucune réinitialisation dans cette session'
          : `Dernière réinitialisation : ${age}`}
      </p>
      <Button type="button" variant="secondary" onClick={press} disabled={pressing}>
        {pressing ? 'Réinitialisation…' : 'Réinitialiser la démo'}
      </Button>
      {refusal === null ? null : (
        <p className="text-negative">
          {refusal.message} Réessayez à {retryTime(refusal.retryAt)}.
        </p>
      )}
      {failure === null ? null : <p className="text-negative">{failure}</p>}
    </div>
  )
}
