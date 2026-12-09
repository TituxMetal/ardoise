import { useState } from 'react'
import { Button } from '~ui'
import { demoClient } from '../api'
import type { DemoClient } from '../types'
import { resetAge } from '../utils'

type Props = {
  /** The instant of the last Reset as the panel read it, or null before the first. */
  lastResetAt: string | null
  client?: DemoClient
}

const retryTime = (retryAt: string) =>
  new Date(retryAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/**
 * The Reset's corner of the demo panel: the button, the age of the last Reset, the
 * state of the wait, and the sentence naming the blast radius before anyone presses
 * it. A Reset erases every Demo Group, so a row a real User wrote into one goes with
 * it, and so does their seat there; it also deletes every demo session, so every
 * visitor who came in through a Demo account is signed out, the one who pressed
 * included. A real User's own session survives — the Reset deletes the sessions of
 * Demo accounts only — and the sentence says so, because on a shared volume the
 * person pressing is often that real User. The panel says all of it plainly rather
 * than surprising someone on another person's behalf, or letting a tab that goes
 * quiet read as a bug.
 */
export const DemoReset = ({ lastResetAt, client = demoClient }: Props) => {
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
      // The Reset deleted every demo session, a visitor who came in through a Demo
      // account included, so the shell on screen is a signed-in page over a session
      // that no longer exists for them. Re-reading the page is what turns that into
      // the sign-in card instead of a Slate nobody can open.
      window.location.reload()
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
        a écrites, et sa place dans ce Groupe. Il ferme aussi toutes les sessions de démo, y compris
        celle de la personne qui appuie si elle est entrée par un compte de démo, et laisse intacte
        celle d’un vrai Utilisateur.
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
