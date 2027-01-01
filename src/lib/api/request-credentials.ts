import { getApiBaseUrl } from '@/config/env'
import { authStore, type AuthOwner } from '@/lib/auth/auth-store'
import { ApiAuthRequiredError, ApiAuthUnavailableError } from './auth-required'
import { withSsrVisitor } from './ssr-visitor'

export const BACKEND_PROXY_PREFIX = '/backend'
export const GRAPHQL_API_PATH = '/api/v1/graphql'

/** These are the API routes the web app calls with a session. */
export function isBackendPath(path: string): boolean {
  return path === '/graphql' || path === GRAPHQL_API_PATH || path === '/api/ins/dataset-requests' || path === '/api/v1/ngos/finder/export' ||
    /^\/api\/v1\/(?:admin\/campaigns|advanced-map-analytics|advanced-map-datasets|agent|campaigns|learning|legal\/analytics|notifications|short-links)(?:\/|$)/u.test(path)
}

export type ApiAuthentication = boolean | { readonly required: true; readonly owner?: AuthOwner }

interface BrowserApi {
  readonly localProxy?: boolean
  readonly proxyGraphql?: boolean
  readonly waitForClerk?: () => Promise<boolean>
  readonly getBearer?: () => Promise<string | null>
}

let browserApi: BrowserApi | undefined

/** Installed by the browser entry before hydration. */
export function configureBrowserApi(options?: BrowserApi): void {
  browserApi = options
}

export type ApiRequest = { readonly url: string; readonly init: RequestInit }

function apiTarget(url: string) {
  const origin = window.location.origin
  const target = new URL(url, origin)
  const backend = isBackendPath(target.pathname) && target.origin === new URL(getApiBaseUrl() || '/', origin).origin
  const localOverview = target.origin === origin && target.pathname === '/api/pnrr/overview'
  return { target, backend, localOverview }
}

/** Route development requests through the proxy and keep gateway credentials on the web origin. */
export function prepareApiRequest(url: string, init: RequestInit): ApiRequest {
  const baseInit: RequestInit = { ...init, credentials: 'omit' }
  // An explicitly supplied Cookie header would survive credentials: 'omit' on the server.
  const headers = new Headers(init.headers)
  if (headers.has('cookie')) {
    headers.delete('cookie')
    baseInit.headers = headers
  }
  if (typeof window === 'undefined') return { url, init: withSsrVisitor(url, baseInit) }
  const { target, backend, localOverview } = apiTarget(url)
  if (browserApi && backend && (target.pathname === GRAPHQL_API_PATH || browserApi.localProxy)) {
    const prefix = target.pathname === GRAPHQL_API_PATH && !browserApi.proxyGraphql ? '' : BACKEND_PROXY_PREFIX
    return { url: prefix + target.pathname + target.search, init: { ...baseInit, credentials: 'same-origin', redirect: 'error' } }
  }
  if (localOverview) return { url, init: { ...baseInit, credentials: 'same-origin', redirect: 'error' } }
  return { url, init: baseInit }
}

/** Public reads never consult Clerk. Private and gated reads resolve the current browser token. */
export async function resolveApiRequest(url: string, init: RequestInit, authenticate: ApiAuthentication = false): Promise<ApiRequest> {
  const request = prepareApiRequest(url, init)
  const required = typeof authenticate === 'object'
  const owner = required ? authenticate.owner ?? authStore.getOwner() : authenticate && authStore.getOwner()
  if (owner && authStore.getOwner() !== owner) throw new ApiAuthRequiredError()
  if (new Headers(init.headers).has('authorization')) {
    return { ...request, init: { ...request.init, cache: 'no-store', redirect: 'error' } }
  }
  if (!authenticate) return request
  if (typeof window === 'undefined' || !browserApi?.getBearer) {
    if (required) throw new ApiAuthRequiredError()
    return request
  }
  const { backend, localOverview } = apiTarget(url)
  if (!backend && !localOverview) {
    if (required) throw new ApiAuthRequiredError()
    return request
  }

  init.signal?.throwIfAborted()
  if (!authStore.getSnapshot().value.isLoaded && browserApi.waitForClerk) {
    if (!(await browserApi.waitForClerk())) throw new ApiAuthUnavailableError()
  }
  init.signal?.throwIfAborted()
  const token = await browserApi.getBearer()
  init.signal?.throwIfAborted()
  if (owner && authStore.getOwner() !== owner) throw new ApiAuthRequiredError()
  if (!token) {
    const state = authStore.getSnapshot().value
    if (!state.isLoaded || state.isSignedIn) throw new ApiAuthUnavailableError()
    if (required) throw new ApiAuthRequiredError()
    return request
  }
  const headers = new Headers(request.init.headers)
  headers.set('authorization', `Bearer ${token}`)
  const sessionEnd = authStore.getDocumentSessionSignal()
  const signal = request.init.signal ? AbortSignal.any([request.init.signal, sessionEnd]) : sessionEnd
  return { ...request, init: { ...request.init, headers, signal, cache: 'no-store', redirect: 'error' } }
}

export async function fetchApi(url: string, init: RequestInit = {}, authenticate?: ApiAuthentication): Promise<Response> {
  if (typeof window !== 'undefined' && browserApi && authenticate === undefined) {
    const { target, backend } = apiTarget(url)
    if (backend && requiresDocumentOwner(target.pathname, init.method)) {
      // Editors and offline callbacks belong to the document's first signed-in account.
      const owner = authStore.getOwner()
      if (!owner || authStore.isReplacingSession()) throw new ApiAuthRequiredError()
      authenticate = { required: true, owner }
    }
  }
  const request = await resolveApiRequest(url, init, authenticate)
  if (typeof authenticate === 'object' && authenticate.owner && authStore.getOwner() !== authenticate.owner) {
    throw new ApiAuthRequiredError()
  }
  return fetch(request.url, request.init)
}

function requiresDocumentOwner(path: string, method?: string): boolean {
  return /^\/api\/v1\/(?:admin\/campaigns|advanced-map-analytics\/maps)(?:\/|$)/u.test(path) ||
    /^\/api\/v1\/advanced-map-datasets(?:\/(?!public(?:\/|$))|$)/u.test(path) ||
    (method === 'POST' && path === '/api/v1/short-links') ||
    /^\/api\/v1\/campaigns\/[^/]+\/entities\/[^/]+\/config$/u.test(path)
}
