import { getApiBaseUrl } from '@/config/env'

export const BACKEND_PROXY_PREFIX = '/backend'
export const GRAPHQL_API_PATH = '/api/v1/graphql'

/** These are the API routes the web app calls with a session. */
export function isBackendPath(path: string): boolean {
  return path === '/graphql' || path === GRAPHQL_API_PATH || path === '/api/ins/dataset-requests' ||
    /^\/api\/v1\/(?:admin\/campaigns|advanced-map-analytics|advanced-map-datasets|agent|auth\/session|campaigns|learning|legal\/analytics|notifications|short-links)(?:\/|$)/u.test(path)
}

type BrowserSession = {
  readonly localProxy?: boolean
  readonly proxyGraphql?: boolean
  readonly waitForSession?: () => Promise<boolean>
  readonly getBearer?: () => Promise<string | null>
}

let browserSession: BrowserSession | undefined

/** Configured before hydration when the web app has a Clerk instance. */
export function enableBrowserSessionProxy(options: BrowserSession = {}): void {
  browserSession = options
}

export type VerifiedSsrSession = { readonly cookie: string; readonly userId: string }

let readSsrSession: () => VerifiedSsrSession | null = () => null

/** Installed by the server entry; backed by request-local state. */
export function installSsrSessionReader(reader: () => VerifiedSsrSession | null): void {
  readSsrSession = reader
}

export function hasSsrSession(): boolean {
  return readSsrSession() !== null
}

export function readSsrUserId(): string | null {
  return readSsrSession()?.userId ?? null
}

type ApiRequest = {
  readonly url: string
  readonly init: RequestInit
  readonly browserAuth?: 'cookie' | 'bearer'
}

export function prepareApiRequest(url: string, init: RequestInit, authenticate = true): ApiRequest {
  if (typeof window !== 'undefined') {
    const origin = window.location.origin
    const target = new URL(url, origin)
    const path = target.pathname
    if (
      browserSession &&
      isBackendPath(path) &&
      target.origin === new URL(getApiBaseUrl() || '/', origin).origin
    ) {
      // Preserve direct REST routes and their gateway policies in deployed
      // environments. Local development proxies them to the local API.
      if (path === GRAPHQL_API_PATH || browserSession.localProxy) {
        const proxyPath = path === GRAPHQL_API_PATH && !browserSession.proxyGraphql ? path : BACKEND_PROXY_PREFIX + path
        return {
          url: proxyPath + target.search,
          init: { ...init, credentials: authenticate ? 'same-origin' : 'omit', cache: 'no-store', redirect: 'error' },
          ...(authenticate && { browserAuth: 'cookie' }),
        }
      }
      if (authenticate && target.origin !== origin) return { url, init, browserAuth: 'bearer' }
      return { url, init: { ...init, credentials: authenticate ? 'same-origin' : 'omit', cache: 'no-store' }, ...(authenticate && { browserAuth: 'cookie' }) }
    }
    const localApi = browserSession && target.origin === origin && path.startsWith('/api/')
    return {
      url,
      init: authenticate ? init : { ...init, credentials: 'omit' },
      ...(localApi && authenticate && { browserAuth: 'cookie' }),
    }
  }

  const cookie = authenticate ? readSsrSession()?.cookie : null
  if (cookie) {
    const api = new URL(getApiBaseUrl())
    const target = new URL(url, api)
    if (target.origin === api.origin && isBackendPath(target.pathname)) {
      const headers = new Headers(init.headers)
      headers.set('cookie', cookie)
      // The SSR entry only supplies a cookie from this web request.
      headers.set('sec-fetch-site', 'same-origin')
      return { url, init: { ...init, headers, cache: 'no-store', redirect: 'error' } }
    }
  }
  return { url, init }
}

/** Resolve credentials before a fetch and before any last-moment checks in its caller. */
export async function resolveApiRequest(url: string, init: RequestInit, authenticate = true): Promise<ApiRequest> {
  const request = prepareApiRequest(url, init, authenticate)
  if (request.browserAuth === 'cookie' && (await browserSession?.waitForSession?.()) === false) {
    return { ...request, init: { ...request.init, credentials: 'omit' } }
  }
  if (request.browserAuth === 'bearer') {
    const token = await browserSession?.getBearer?.()
    if (token) {
      const headers = new Headers(request.init.headers)
      headers.set('authorization', `Bearer ${token}`)
      return { url: request.url, init: { ...request.init, headers, cache: 'no-store', redirect: 'error' } }
    }
  }
  return request
}

export async function fetchApi(url: string, init: RequestInit = {}, authenticate = true): Promise<Response> {
  const request = await resolveApiRequest(url, init, authenticate)
  return fetch(request.url, request.init)
}
