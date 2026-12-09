import { createApiClient, unwrap, type HttpClientOptions } from '~/lib/http.client'
import type { DemoClient, DemoResetRefusal } from '../types'

/** The code the API answers when the demo's last Reset threw: a demo, minus its dataset. */
const DEMO_UNAVAILABLE_CODE = 'DEMO_RESET_FAILED'

/**
 * Whether a status read failed because the demo itself is broken — the API answering
 * `503` — rather than because the route never answered. The two are not the same
 * question: a demo that cannot be restored is still a demo, so its closed registration
 * path must stay closed, while a read that failed says nothing about the instance.
 */
export const demoUnavailable = (error: unknown): boolean =>
  error instanceof Error && error.message === DEMO_UNAVAILABLE_CODE

export const createDemoClient = (options: HttpClientOptions = {}): DemoClient => {
  const http = createApiClient(options.baseUrl ?? '/api', options.fetch)
  return {
    // The status route is the one signal the interface reads for demo mode: a
    // 404 means "the app as usual", so both the panel and the registration path
    // derive from this single answer.
    status: async () => {
      const response = await http.demo.status.$get()
      if (response.status === 404) {
        return null
      }
      if (response.status === 503) {
        throw new Error(DEMO_UNAVAILABLE_CODE)
      }
      return unwrap(response)
    },
    // The switch answers the session cookie in the browser's own cookie jar, so
    // there is nothing to read here: `unwrap` only turns a refusal into a throw.
    switch: async userId => {
      await unwrap(await http.demo.sessions.$post({ json: { userId } }))
    },
    reset: async () => {
      const response = await http.demo.reset.$post()
      if (response.status === 409) {
        const refusal = (await response.json()) as DemoResetRefusal
        return { refused: true, ...refusal }
      }
      return { refused: false, status: await unwrap(response) }
    }
  }
}

export const demoClient: DemoClient = createDemoClient()
