import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { BACKEND_PROXY_PREFIX, GRAPHQL_API_PATH, isBackendPath } from '@/lib/api/request-credentials'
import { proxyGraphql } from '@/server/graphql-proxy'
import { acceptsBrowserSession, getBackendProxyTarget, proxySessionCookie } from '@/server/backend-proxy'

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' }
const REQUEST_HEADERS = ['accept', 'authorization', 'content-type', 'last-event-id', 'x-expected-user-id'] as const
const RESPONSE_HEADERS = ['content-type', 'content-disposition', 'retry-after', 'x-vercel-ai-ui-message-stream'] as const

type StreamingRequestInit = RequestInit & { duplex?: 'half' }

async function proxyBackend({ request }: { request: Request }): Promise<Response> {
  if (!import.meta.env.DEV) return new Response(null, { status: 404, headers: PRIVATE_HEADERS })

  const url = new URL(request.url)
  const path = url.pathname.slice(BACKEND_PROXY_PREFIX.length)
  if (!isBackendPath(path) || /%2f|%5c/iu.test(path)) {
    return new Response(null, { status: 404, headers: PRIVATE_HEADERS })
  }
  if (path === GRAPHQL_API_PATH && request.method === 'POST') return proxyGraphql({ request })

  const cookie = request.headers.has('authorization') ? null : await proxySessionCookie(request)
  if (cookie && !acceptsBrowserSession(request, request.headers.has('origin') ? getRequestUrl().origin : undefined)) {
    return new Response(null, { status: 403, headers: PRIVATE_HEADERS })
  }

  const target = getBackendProxyTarget(request.url)
  if (!target) return new Response(null, { status: 503, headers: PRIVATE_HEADERS })

  const headers = new Headers()
  for (const name of REQUEST_HEADERS) {
    const value = request.headers.get(name)
    if (value !== null) headers.set(name, value)
  }
  if (cookie) {
    headers.set('cookie', cookie)
    headers.set('sec-fetch-site', 'same-origin')
  }

  try {
    const init: StreamingRequestInit = {
      method: request.method,
      headers,
      ...(request.body && { body: request.body, duplex: 'half' }),
      signal: request.signal,
      cache: 'no-store',
      redirect: 'error',
    }
    const response = await fetch(target + path + url.search, init)
    const responseHeaders = new Headers(PRIVATE_HEADERS)
    responseHeaders.set('X-Content-Type-Options', 'nosniff')
    responseHeaders.set('Content-Security-Policy', "sandbox; default-src 'none'")
    for (const name of RESPONSE_HEADERS) {
      const value = response.headers.get(name)
      if (value !== null) responseHeaders.set(name, value)
    }
    return new Response(response.body, {
      headers: responseHeaders,
      status: response.status,
      statusText: response.statusText,
    })
  } catch {
    return Response.json({ ok: false, error: 'UPSTREAM_UNAVAILABLE' }, { status: 502, headers: PRIVATE_HEADERS })
  }
}

export const Route = createFileRoute('/backend/$')({
  server: {
    handlers: {
      GET: proxyBackend,
      HEAD: proxyBackend,
      POST: proxyBackend,
      PUT: proxyBackend,
      PATCH: proxyBackend,
      DELETE: proxyBackend,
    },
  },
})
