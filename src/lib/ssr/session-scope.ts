import { AsyncLocalStorage } from 'node:async_hooks'
import { env, getApiBaseUrl } from '@/config/env'
import { installSsrSessionReader, type VerifiedSsrSession } from '@/lib/api/request-credentials'
import { inspectClerkCookies, isFreshClerkSession, type ClerkSessionCookie } from '@/lib/auth/session-cookie'
import { createLogger } from '@/lib/logger'
import { asNoStore } from './da-name-scope'

const logger = createLogger('ssr-auth')
const sessionScope = new AsyncLocalStorage<VerifiedSsrSession | null>()
installSsrSessionReader(() => sessionScope.getStore() ?? null)

async function verifySession(request: Request, session: ClerkSessionCookie | null): Promise<VerifiedSsrSession | null> {
  if (!session || !isFreshClerkSession(session)) return null
  const cookie = `__session=${session.token}`
  try {
    const endpoint = new URL('/api/v1/auth/session', getApiBaseUrl())
    if (endpoint.origin === new URL(request.url).origin || !['https:', 'http:'].includes(endpoint.protocol)) return null
    const response = await fetch(endpoint, {
      headers: { cookie },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(650)]),
    })
    if (response.status === 204) return { cookie, userId: session.userId }
    if (response.status !== 401 && response.status !== 403) {
      logger.warn('Session verification unavailable', { status: response.status })
    }
    return null
  } catch {
    if (!request.signal.aborted) logger.warn('Session verification request failed')
    return null
  }
}

export async function withSessionScope(
  request: Request,
  handle: () => Promise<Response>,
): Promise<Response> {
  const publishableKey = env.VITE_CLERK_PUBLISHABLE_KEY
  if (!publishableKey || (request.method !== 'GET' && request.method !== 'HEAD')) return handle()
  const path = new URL(request.url).pathname
  if (/^\/(?:api|backend|_serverFn|_build|assets)\//u.test(path) || /\.(?:png|svg|jpe?g|webp|json)$/iu.test(path)) {
    return handle()
  }

  const { session, mayRestore } = await inspectClerkCookies(request.headers.get('cookie'), publishableKey)
  const verified = await verifySession(request, session)
  const response = await sessionScope.run(verified, handle)
  if (session || mayRestore) return asNoStore(response)

  const headers = new Headers(response.headers)
  if (headers.get('vary')?.split(',').some((value) => ['*', 'cookie'].includes(value.trim().toLowerCase()))) return response
  headers.append('vary', 'Cookie')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
