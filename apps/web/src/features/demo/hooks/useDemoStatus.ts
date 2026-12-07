import { useCallback, useEffect, useState } from 'react'
import type { DemoClient, DemoStatus } from '../types'

/**
 * What `/demo/status` said, with the answers that are not the same answer kept apart:
 * the read is still in flight, the instance is not a demo, the instance is a demo, or
 * the read never answered. A `null` for all four is what let a demo instance offer the
 * registration path while its own answer was still on the way.
 */
export type DemoRead =
  | { kind: 'pending' }
  | { kind: 'demo'; status: DemoStatus }
  | { kind: 'not-demo' }
  | { kind: 'failed' }

/** The last status the panel read, and the way a Reset hands it a fresher one. */
export type DemoStatusRead = {
  /** Where the read stands. Nothing but a demo instance gives the panel a status. */
  read: DemoRead
  /** The demo's status when the read found one, and `null` in every other case. */
  status: DemoStatus | null
  /**
   * Whether the registration path may be advertised. Only a confirmed `404` — the
   * route answering that this instance is not a demo — opens it: while the answer is
   * in flight nothing is advertised, because the instance may be one whose
   * registration is closed. A failed read fails open, deliberately: the status route
   * and `/auth/sign-up/email` live on the same API, so a read that failed usually
   * means registration is down anyway, while hiding the only account-creation path
   * from a real User because of one hiccup is the worse error. A demo instance still
   * owns its door: it refuses sign-up on the server whatever this page renders.
   */
  registrationOpen: boolean
  /** Puts the status a Reset answered in its place, so the age moves without a reload. */
  replace: (status: DemoStatus) => void
}

/**
 * The one read of `/demo/status` the interface makes. Every surface that hides or
 * shows something in demo mode — the panel, the sign-in card, the landing and the
 * About page — derives it from this answer, so a `404` reaching one of them reaches
 * them all: one signal, one place.
 *
 * The client is required, and that is the point: the singleton lives only in each
 * surface's defaulted prop, which a spec reaches by mocking the `~features/demo`
 * barrel. A default here would be a second copy of it, imported from `../api`, that
 * no barrel mock can replace — a spec would then read the real `/demo/status` over
 * the network while its mock sat unused.
 */
export const useDemoStatus = (client: DemoClient): DemoStatusRead => {
  const [read, setRead] = useState<DemoRead>({ kind: 'pending' })

  useEffect(() => {
    let disposed = false
    client
      .status()
      .then(next => {
        if (!disposed) {
          setRead(next === null ? { kind: 'not-demo' } : { kind: 'demo', status: next })
        }
      })
      .catch(() => {
        // A read that never answered is not a `404`: it says nothing about the
        // instance, so it must not be read as "no demo here" either.
        if (!disposed) {
          setRead({ kind: 'failed' })
        }
      })
    return () => {
      disposed = true
    }
  }, [client])

  const replace = useCallback((status: DemoStatus) => {
    setRead({ kind: 'demo', status })
  }, [])

  return {
    read,
    status: read.kind === 'demo' ? read.status : null,
    registrationOpen: read.kind === 'not-demo' || read.kind === 'failed',
    replace
  }
}
