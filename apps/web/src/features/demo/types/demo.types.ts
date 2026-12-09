import type { DemoResetRefusalDto } from 'api/demo/application'
import type { InferResponseType } from 'hono/client'
import type { ApiClient } from '~/lib/http.client'

/** The panel's whole answer, as the API types it. */
export type DemoStatus = InferResponseType<ApiClient['demo']['status']['$get'], 200>

/**
 * The refusal a press inside the button's interval answers. The route carries two
 * shapes, and the typed client collapses a two-status answer, so the body comes from
 * the API's own DTO: one contract, never a copy that drifts.
 */
export type DemoResetRefusal = DemoResetRefusalDto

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
  /** A demo whose last Reset threw: it is a demo, it just has no dataset to hand out. */
  | { kind: 'unavailable' }

/** The last status the panel read. */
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
}

/** What pressing the Reset did: a fresh status, or the instant the button frees up. */
export type DemoResetOutcome =
  | { refused: false; status: DemoStatus }
  | ({ refused: true } & DemoResetRefusal)

export type DemoClient = {
  /** `null` when the status route answers 404: this instance is not a demo. */
  status: () => Promise<DemoStatus | null>
  /**
   * Becomes the Demo account the id names, the server relaying the session
   * cookie. No body answers; a refused id rejects, and the two refusals — a
   * real User, an id that does not exist — read the same.
   */
  switch: (userId: string) => Promise<void>
  /** Resets the demo, or says when the button may be pressed again. */
  reset: () => Promise<DemoResetOutcome>
}
