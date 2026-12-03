import { hc } from 'hono/client'
import type { AppType } from 'api/createApp'

/** The typed Hono client for the API, built by {@link createApiClient}. */
export type ApiClient = ReturnType<typeof hc<AppType>>

export type ApiFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export type HttpClientOptions = {
  baseUrl?: string
  fetch?: ApiFetch
}

export const createApiClient = (baseUrl: string, fetch?: ApiFetch): ApiClient =>
  hc<AppType>(baseUrl, fetch ? { fetch } : undefined)

/** Reads the JSON body of an ok response; throws the API message otherwise. */
export const unwrap = async <T>(response: {
  ok: boolean
  status: number
  json: () => Promise<T>
}): Promise<T> => {
  if (!response.ok) {
    // `json()` is untyped at this boundary; the API's error filter always answers
    // `{ message }`, and any other shape falls back to the sentence below.
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(body?.message ?? 'Réponse inattendue du serveur')
  }
  if (response.status === 204) {
    // A 204 carries no body, so the caller's T is the emptiness it asked for.
    return undefined as T
  }
  return await response.json()
}
