import type { InferResponseType } from 'hono/client'
import type { ApiClient } from '~/lib/http.client'

/** The panel's whole answer, as the API types it. */
export type DemoStatus = InferResponseType<ApiClient['demo']['status']['$get'], 200>

export type DemoClient = {
  /** `null` when the status route answers 404: this instance is not a demo. */
  status: () => Promise<DemoStatus | null>
  /**
   * Becomes the Demo account the id names, the server relaying the session
   * cookie. No body answers; a refused id rejects, and the two refusals — a
   * real User, an id that does not exist — read the same.
   */
  switch: (userId: string) => Promise<void>
}
