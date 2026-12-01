import { randomUUID } from 'node:crypto'
import { getSiteUrl } from '@/config/env'
import { AUTH_SESSION_CALLBACK_PATH as CALLBACK } from '@/lib/auth/constants'
import { clerkIssuerForKey, parseClerkCookies } from '@/lib/auth/session-cookie'
import { suffixFor } from '@/lib/auth/session-hint'

const RETURN_COOKIE = '__Host-ta-auth-return'
const RECOVERY_COOLDOWN = '__Host-ta-auth-recovery'
const STATE_PATTERN = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u
const CALLBACK_PARAMETERS = ['__clerk_handshake_nonce', '__clerk_handshake', '__clerk_db_jwt'] as const
const FAPI_COOKIES = ['__clerk_handshake', '__clerk_handshake_nonce', '__clerk_db_jwt', '__clerk_redirect_count', '__refresh'] as const
const RECOVERY_TIMEOUT_MS = 2_500
const NO_STORE = 'private, no-store'

function redirect(location: string, upstream?: Response, cookies: readonly string[] = []): Response {
  const headers = new Headers({ location, 'cache-control': NO_STORE, 'cdn-cache-control': 'no-store', 'referrer-policy': 'no-referrer' })
  for (const cookie of [...(upstream?.headers.getSetCookie() ?? []), ...cookies]) headers.append('set-cookie', cookie)
  return new Response(null, { status: 303, headers })
}

function safeReturnPath(value: string | null | undefined, origin: string): string | null {
  if (!value?.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null
  const parsed = new URL(value, origin)
  return parsed.origin === origin && !parsed.pathname.startsWith('//') && parsed.pathname !== CALLBACK
    ? parsed.pathname + parsed.search
    : null
}

function browserCookie(name: string, value: string, seconds: number): string {
  return `${name}=${value}; Max-Age=${seconds}; Path=/; HttpOnly; Secure; SameSite=Lax`
}

async function toClerkCookieHeader(cookies: ReadonlyMap<string, string | null>, key: string): Promise<string> {
  const suffix = await suffixFor(key)
  const basic = ['__session', '__client_uat', ...FAPI_COOKIES]
  const names = suffix ? [...basic, ...basic.map(name => `${name}_${suffix}`)] : basic
  return names.flatMap(name => {
    const value = cookies.get(name)
    return value !== undefined && value !== null ? [`${name}=${value}`] : []
  }).join('; ')
}

async function askApi(
  origin: string, query: URLSearchParams, cookie: string,
  request: Request,
): Promise<Response | null> {
  try {
    const base = process.env.INTERNAL_API_URL
    const relayKey = process.env.AUTH_DOCUMENT_RELAY_KEY
    if (!base || !relayKey || !/^[\w-]{43,128}$/u.test(relayKey)) return null
    const endpoint = new URL(base)
    endpoint.pathname = endpoint.pathname.replace(/\/+$/u, '') + '/api/v1/auth/document-session'
    endpoint.search = ''
    endpoint.hash = ''
    if (endpoint.origin === origin || !['https:', 'http:'].includes(endpoint.protocol)) return null
    return await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-auth-document-key': relayKey },
      body: JSON.stringify({ origin, query: query.toString() }),
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(RECOVERY_TIMEOUT_MS)]),
    })
  } catch {
    return null
  }
}

/** Sends only the fixed callback and its opaque state to Clerk. The original URL stays on the app origin. */
export async function recoverClerkDocument(
  request: Request, key: string, shouldRestore: boolean,
): Promise<Response | null> {
  if (request.method !== 'GET') return null
  const address = new URL(request.url)
  const callback = address.pathname === CALLBACK
  if (!callback && (!shouldRestore || !request.headers.get('accept')?.includes('text/html'))) return null
  const origin = new URL(getSiteUrl()).origin
  const issuer = clerkIssuerForKey(key)
  if (address.host !== new URL(origin).host || !issuer) return callback ? redirect('/') : null

  const cookieHeader = request.headers.get('cookie') ?? ''
  const cookies = parseClerkCookies(cookieHeader)
  if (!callback && cookies.has(RECOVERY_COOLDOWN)) return null
  const state = callback ? address.searchParams.get('state') : randomUUID()
  if (!state || !STATE_PATTERN.test(state)) return callback ? redirect('/') : null
  const returnName = `${RETURN_COOKIE}-${state}`
  const storedPath = callback ? cookies.get(returnName) : null
  let returnPath: string | null = null
  try {
    returnPath = safeReturnPath(callback ? decodeURIComponent(storedPath ?? '') : address.pathname + address.search, origin)
  } catch {
    // Invalid return cookies cannot affect the redirect destination.
  }
  if (!returnPath) return callback ? redirect('/') : null
  const encoded = encodeURIComponent(returnPath)
  if (encoded.length > 2400) return callback ? redirect('/') : null

  const query = new URLSearchParams({ state })
  for (const name of CALLBACK_PARAMETERS) {
    const value = address.searchParams.get(name)
    if (callback && value) query.set(name, value)
  }
  const upstream = await askApi(origin, query, await toClerkCookieHeader(cookies, key), request)
  const location = upstream?.headers.get('location')
  if (location && upstream?.status === 307) {
    try {
      const destination = new URL(location)
      if (!destination.username && !destination.password && destination.origin === issuer && destination.pathname === '/v1/client/handshake') {
        return redirect(destination.href, upstream, callback ? [] : [
          browserCookie(returnName, encoded, 120),
          browserCookie(RECOVERY_COOLDOWN, '1', 60),
        ])
      }
    } catch {
      // Ignore a malformed Location from upstream.
    }
  }

  const cooldown = browserCookie(RECOVERY_COOLDOWN, '1', 60)
  if (!callback) {
    if (upstream && (upstream.status === 204 || upstream.status === 401) && upstream.headers.getSetCookie().length > 0) {
      return redirect(returnPath, upstream, [cooldown])
    }
    return null
  }
  return redirect(returnPath, upstream ?? undefined, [browserCookie(returnName, '', 0), cooldown])
}

export function isClerkRecoveryCallback(path: string): boolean {
  return path === CALLBACK
}

/** Inspect the original browser request before the router normalizes Accept. */
export function isBrowserDocument(request: Request): boolean {
  const destination = request.headers.get('sec-fetch-dest')
  if (destination !== null) return destination === 'document'
  return request.headers.get('accept')?.split(',').some(value => value.trim().startsWith('text/html')) === true
}
