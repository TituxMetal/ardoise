import type { InferResponseType } from 'hono/client'
import type { ApiClient } from '~/lib/http.client'

/** The panel's whole answer, as the API types it. */
export type DemoStatus = InferResponseType<ApiClient['demo']['status']['$get'], 200>

export type DemoClient = {
  /** `null` when the status route answers 404: this instance is not a demo. */
  status: () => Promise<DemoStatus | null>
}
