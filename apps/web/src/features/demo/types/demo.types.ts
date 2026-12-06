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
