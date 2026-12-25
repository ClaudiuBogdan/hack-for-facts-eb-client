import { createIsomorphicFn } from '@tanstack/react-start'
import { env } from '@/config/env'

/**
 * What a server-rendered page says about its own response, shared by every route that blocks on reads under the
 * SSR deadline (`/entities/$cui`, `/primarie/$cui`, `/companies/$cui`).
 */

export const DEGRADED_RESPONSE_STATUS = 503
export const DEGRADED_RETRY_AFTER_SECONDS = 5

/** The request's origin on the server, the page's on the client: a head names the site by `readSiteUrl` instead. */
const readRequestOrigin = createIsomorphicFn()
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

const SITE_ORIGIN = 'https://transparenta.eu'

/**
 * The address a head names the site by, the same on the server and in the browser: the configured one, else the page's
 * own. The site's own host is always https: a render Cloudflare may share is rebuilt from its address alone, without the
 * header that says how the reader came (`src/server.ts`). The root reads it once, for every head (`match.context.siteUrl`).
 */
export async function readSiteUrl(): Promise<string | undefined> {
  if (env.VITE_SITE_URL) return env.VITE_SITE_URL
  const origin = await Promise.resolve().then(() => readRequestOrigin()).catch(() => undefined)
  return origin === SITE_ORIGIN.replace('https:', 'http:') ? SITE_ORIGIN : origin
}

/** The request's own signal on the server: aborted when the reader closes the connection before the answer. */
export const readRequestSignal = createIsomorphicFn()
  .client((): AbortSignal | undefined => undefined)
  .server(async (): Promise<AbortSignal | undefined> => {
    const { getRequest } = await import('@tanstack/react-start/server')

    return getRequest().signal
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
 * matching `Retry-After` and `no-store` are the server entry's too: it puts
 * `createDegradedHeaders()` on every page that goes out with this status.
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

/**
 * A record page whose record the server could not read (failed, or late): the head cannot name it, so the render goes
 * out as a 503 no cache keeps, under the site's generic head, never as a 200 named by its address (GSC-001). The page
 * is served as always, and its own queries read the record in the browser.
 *
 * A loader adds `await markRecordUnread()` to its data, and its route's `head` answers `{}` for data so marked. On the
 * server only: in the browser, a loader that returned before its read is no failed read. A page that shows its loader's
 * record runs the loader again (`useReadUnreadRecord`).
 */
export type RecordUnread = { readonly recordUnread?: true }

export async function markRecordUnread(): Promise<{ readonly recordUnread: true }> {
  await markResponseDegraded()
  return { recordUnread: true }
}
