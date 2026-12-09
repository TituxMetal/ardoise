import { useEffect, useState } from 'react'
import { demoUnavailable } from '../api'
import type { DemoClient, DemoRead, DemoStatusRead } from '../types'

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
      .catch(error => {
        // A read that never answered is not a `404`: it says nothing about the
        // instance, so it must not be read as "no demo here" either. A demo whose own
        // Reset threw is the exception — it answered, and what it said is that it has
        // no dataset to serve, which is not a reason to offer a registration it refuses.
        if (!disposed) {
          setRead(demoUnavailable(error) ? { kind: 'unavailable' } : { kind: 'failed' })
        }
      })
    return () => {
      disposed = true
    }
  }, [client])

  return {
    read,
    status: read.kind === 'demo' ? read.status : null,
    registrationOpen: read.kind === 'not-demo' || read.kind === 'failed'
  }
}
