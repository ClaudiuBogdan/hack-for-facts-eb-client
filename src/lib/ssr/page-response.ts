import { createIsomorphicFn } from '@tanstack/react-start'

/**
 * What a server-rendered page says about its own response, shared by every route that blocks on reads under the
 * SSR deadline (`/entities/$cui`, `/primarie/$cui`, `/companies/$cui`).
 */

export const DEGRADED_RESPONSE_STATUS = 503
export const DEGRADED_RETRY_AFTER_SECONDS = 5

/**
 * The request's origin on the server, the page's on the client: the `siteUrl` a head's canonical is built from, the
 * same on both sides (`getSiteUrl()`'s fallback differs between them when `VITE_SITE_URL` is unset).
 */
export const readRequestOrigin = createIsomorphicFn()
  .client(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    return window.location.origin
  })
  .server(async (): Promise<string | undefined> => {
    const { getRequestUrl } = await import('@tanstack/react-start/server')

    return getRequestUrl().origin
  })

/**
 * Mark the response as served past the SSR deadline. Browsers render a 503
 * body like any other, so readers get the shell and the client recovery, while
 * crawlers and link unfurlers — which run no JavaScript and keep whatever
 * `<title>`/`og:` tags they saw — treat it as temporary instead of indexing
 * or caching the placeholder head. Nitro's route cache stores nothing at or
 * above 400, which no `Cache-Control` value could guarantee on its own.
 *
 * The status only reaches the HTML response through `src/server.ts`: the
 * stream renderer reads the router's status store, not the response's. The
 * matching `Retry-After` travels with the route's `headers`, the one channel
 * the renderer merges into the HTML response.
 */
export const markResponseDegraded = createIsomorphicFn()
  .client(() => undefined)
  .server(async (): Promise<void> => {
    const { setResponseStatus } = await import('@tanstack/react-start/server')

    setResponseStatus(DEGRADED_RESPONSE_STATUS)
  })

/** Headers for a response served past the SSR deadline. */
export function createDegradedHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'no-store',
    'Retry-After': String(DEGRADED_RETRY_AFTER_SECONDS),
  }
}
