import { useEffect, useState } from 'react'
import { demoClient } from '../api'
import type { DemoClient, DemoStatus } from '../types'

/** The last status the panel read, and the way a Reset hands it a fresher one. */
export type DemoStatusRead = {
  /** `null` while the read is in flight and on an instance that is not a demo. */
  status: DemoStatus | null
  /** Puts the status a Reset answered in its place, so the age moves without a reload. */
  replace: (status: DemoStatus) => void
}

/**
 * The one read of `/demo/status` the interface makes. Every surface that hides or
 * shows something in demo mode — the panel, the sign-in card, the landing and the
 * About page — derives it from this answer, so a `404` reaching one of them reaches
 * them all: one signal, one place.
 */
export const useDemoStatus = (client: DemoClient = demoClient): DemoStatusRead => {
  const [status, setStatus] = useState<DemoStatus | null>(null)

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

  return { status, replace: setStatus }
}
