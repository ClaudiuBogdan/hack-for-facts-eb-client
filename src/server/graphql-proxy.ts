import { GRAPHQL_API_PATH as API_PATH } from '@/lib/api/request-credentials'
import { getRequestUrl } from '@tanstack/react-start/server'
import { acceptsBrowserSession, getBackendProxyTarget, proxySessionCookie } from '@/server/backend-proxy'

import { carriesOlderKey } from '@/lib/disclosure-key'

/**
 * A GraphQL-shaped error envelope.
 *
 * The client's transport branches on `errors[].extensions.code`, so a proxy
 * failure has to speak the same language as the API instead of returning an
 * HTML error page or an empty body. `UPSTREAM_UNAVAILABLE` /
 * `PROXY_MISCONFIGURED` are deliberately NOT any of the module's data codes
 * (`NOT_FOUND`, `TRANSCRIPT_UNAVAILABLE`, `SEARCH_UNAVAILABLE`): a reader must
 * never be told a record does not exist because a proxy hop failed.
 */
function transportErrorResponse(
  status: number,
  code: 'UPSTREAM_UNAVAILABLE' | 'PROXY_MISCONFIGURED' | 'STALE_DISCLOSURE',
  message: string,
): Response {
  return new Response(
    JSON.stringify({ data: null, errors: [{ message, extensions: { code } }] }),
    { status, headers: { 'Content-Type': 'application/json' } },
  )
}

/**
 * Whether a proxied body carries a `meta.disclosureKey` older than the newest
 * seen. Checked only, never noted: the proxy forwards any caller's document,
 * and a caller's aliases must not move the process's newest key. A body that
 * is not JSON is passed on as it is.
 */
function isStaleDisclosure(text: string): boolean {
  try {
    return carriesOlderKey((JSON.parse(text) as { data?: unknown }).data)
  } catch {
    return false
  }
}

export async function proxyGraphql({ request }: { request: Request }): Promise<Response> {
  const target = getBackendProxyTarget(request.url)
  if (!target) {
    return transportErrorResponse(
      503,
      'PROXY_MISCONFIGURED',
      'GraphQL proxy has no upstream target distinct from its own origin.',
    )
  }

  const authorization = request.headers.get('authorization')
  const cookie = authorization === null ? await proxySessionCookie(request) : null
  if (cookie && !acceptsBrowserSession(request, request.headers.has('origin') ? getRequestUrl().origin : undefined)) {
    return new Response(null, { status: 403, headers: { 'cache-control': 'no-store' } })
  }
  const body = await request.text()

  let response: Response
  try {
    response = await fetch(`${target}${API_PATH}`, {
      method: 'POST',
      ...((cookie || authorization !== null) && { redirect: 'error', cache: 'no-store' }),
      signal: request.signal,
      headers: {
        Accept: request.headers.get('accept') ?? 'application/json',
        'Content-Type':
          request.headers.get('content-type') ?? 'application/json',
        ...(authorization !== null ? { Authorization: authorization } : {}),
        ...(cookie ? { Cookie: cookie, 'Sec-Fetch-Site': 'same-origin' } : {}),
      },
      body,
    })
  } catch (cause) {
    // The upstream was never reached. Reported as a transport failure —
    // 502, GraphQL-shaped — so the client can say "we could not contact
    // the server" instead of inventing a data answer.
    return transportErrorResponse(
      502,
      'UPSTREAM_UNAVAILABLE',
      `GraphQL upstream unreachable: ${
        cause instanceof Error ? cause.message : String(cause)
      }`,
    )
  }

  // Pass the upstream answer through UNCHANGED — status and body both.
  // A GraphQL error carries a 200 with `errors[]`, and an auth failure
  // carries its own status; rewriting either would erase the distinction
  // the client branches on.
  const text = await response.text()
  // D6 (API doc 10): never pass on an answer under an older supplier-privacy publication than this process has seen —
  // the same check the transport makes (`@/lib/disclosure-key`).
  if (isStaleDisclosure(text)) {
    return transportErrorResponse(409, 'STALE_DISCLOSURE', 'GraphQL answer under an older supplier-privacy publication than one already seen.')
  }
  // The API's own caching word travels with its answer: it marks one that names a DA supplier `no-store`
  // (PROC-VDWQ), which no cache may then keep.
  const cacheControl = cookie || authorization !== null
    ? 'private, no-store'
    : response.headers.get('cache-control')
  return new Response(text, {
    status: response.status,
    statusText: response.statusText,
    headers: {
      'Content-Type':
        response.headers.get('content-type') ?? 'application/json',
      ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
      Vary: 'Cookie, Authorization',
    },
  })
}
