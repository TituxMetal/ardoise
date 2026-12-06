import { createApiClient, unwrap, type HttpClientOptions } from '~/lib/http.client'
import type { DemoClient } from '../types'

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
      return unwrap(response)
    }
  }
}

export const demoClient: DemoClient = createDemoClient()
