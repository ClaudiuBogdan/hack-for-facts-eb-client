import { getApiBaseUrl } from '@/config/env'
import { getAuthToken } from '@/lib/auth'
import { ApiAuthRequiredError, isAuthRequiredBody } from './auth-required'
import { API_FETCH_REFERRER_POLICY } from './fetch-options'

/**
 * The visitor's sign-in token on first-party API requests (owner, 1 December
 * 2026: lists show their first page to everyone, and later pages to a
 * signed-in visitor only, so every read the API may gate carries the token).
 *
 * Only to our own API (the configured API origin) and to this app's own
 * `/api/` routes (Nitro), only from the browser: a server render stays
 * anonymous, and no token ever goes to another origin. A request that carries
 * a token is never kept by the browser's HTTP cache (`no-store`), so an answer
 * read under one identity is not served to another.
 */

/** Whether a URL is our API or this app's own `/api/` route, as seen from the browser. */
export function isFirstPartyApiUrl(url: string): boolean {
  if (typeof window === 'undefined') return false
  const here = window.location.origin
  try {
    const target = new URL(url, here)
    const api = new URL(getApiBaseUrl() || '/', here)
    if (target.origin === api.origin) return true
    return target.origin === here && target.pathname.startsWith('/api/')
  } catch {
    return false
  }
}

/** The signed-in visitor's token for a first-party URL; null on the server, for a signed-out visitor or another origin. */
export async function firstPartyToken(url: string): Promise<string | null> {
  if (!isFirstPartyApiUrl(url)) return null
  try {
    return await getAuthToken()
  } catch {
    // A token that cannot be read is no token: the read goes out anonymous.
    return null
  }
}

/**
 * The request as it goes out to a first-party URL: with `Authorization:
 * Bearer …` and `cache: 'no-store'` when the visitor is signed in, unchanged
 * otherwise.
 */
export async function withApiAuth(url: string, init: RequestInit = {}): Promise<RequestInit> {
  const token = await firstPartyToken(url)
  if (!token) return init
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token}`)
  return { ...init, headers, cache: 'no-store' }
}

/**
 * `fetch` for a first-party REST or Nitro URL: the signed-in visitor's token
 * (`withApiAuth`), and the paging refusal (HTTP 401 with `AUTH_REQUIRED`)
 * raised as `ApiAuthRequiredError`. Every other answer comes back as it came.
 */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, await withApiAuth(url, { referrerPolicy: API_FETCH_REFERRER_POLICY, ...init }))
  if (response.status === 401) {
    const body: unknown = await response
      .clone()
      .json()
      .catch(() => null)
    if (isAuthRequiredBody(response.status, body)) throw new ApiAuthRequiredError()
  }
  return response
}
