import { AsyncLocalStorage } from 'node:async_hooks'
import { env } from '@/config/env'
import { installSsrSessionReader } from '@/lib/api/request-credentials'
import { clerkSessionCookie } from '@/lib/auth/session-cookie'
import { asNoStore } from './da-name-scope'

const sessionScope = new AsyncLocalStorage<string | null>()
installSsrSessionReader(() => sessionScope.getStore() ?? null)

export async function withSessionScope(request: Request, handle: () => Promise<Response>): Promise<Response> {
  const publishableKey = env.VITE_CLERK_PUBLISHABLE_KEY
  if (!publishableKey || (request.method !== 'GET' && request.method !== 'HEAD')) return handle()
  const path = new URL(request.url).pathname
  if (/^\/(?:api|backend|_serverFn|_build|assets)\//u.test(path) || /\.(?:png|svg|jpe?g|webp|json)$/iu.test(path)) {
    return handle()
  }

  const cookie = await clerkSessionCookie(request.headers.get('cookie'), publishableKey)
  const response = await sessionScope.run(cookie, handle)
  if (cookie) return asNoStore(response)
  // Responses for the same URL can differ after the browser signs in.
  const headers = new Headers(response.headers)
  if (headers.get('vary')?.split(',').some((value) => ['*', 'cookie'].includes(value.trim().toLowerCase()))) return response
  headers.append('vary', 'Cookie')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
