import { isSessionValue, suffixFor } from './session-hint'

const SESSION_COOKIE = '__session'
const CLIENT_UAT = '__client_uat'
const SESSION_JWT = /^[\w-]+\.[\w-]+\.[\w-]+$/u
const REQUEST_TIME_ALLOWANCE_SECONDS = 5

export type ClerkSessionCookie = {
  readonly token: string
  readonly userId: string
  readonly sessionId: string
  readonly expiresAt: number
  readonly issuedAt: number
  readonly notBefore: number
}

export type ClerkCookieSelection = {
  readonly session: ClerkSessionCookie | null
  readonly mayRestore: boolean
  readonly hasSessionMarker: boolean
}

export function clerkIssuerForKey(key: string): string | null {
  const match = /^pk_(?:test|live)_([A-Za-z0-9+/_=-]+)$/u.exec(key)
  if (!match?.[1]) return null
  try {
    const frontendApi = atob(match[1].replace(/-/g, '+').replace(/_/g, '/'))
    if (!frontendApi.endsWith('$')) return null
    const host = frontendApi.slice(0, -1)
    const url = new URL(`https://${host}`)
    return url.host === host && url.href === `${url.origin}/` ? url.origin : null
  } catch {
    return null
  }
}

/** Decode hints for selecting a cookie. The API must verify the signature before trusting any claim. */
function readSessionCookie(token: string | null | undefined, issuer: string): ClerkSessionCookie | null {
  if (!token || token.length > 4096 || !SESSION_JWT.test(token)) return null
  try {
    const payload = token.split('.')[1]!
    const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0))
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> | null
    if (!claims || claims.iss !== issuer ||
      typeof claims.sub !== 'string' || claims.sub.length === 0 ||
      typeof claims.sid !== 'string' || claims.sid.length === 0 ||
      typeof claims.exp !== 'number' || !Number.isSafeInteger(claims.exp) ||
      typeof claims.iat !== 'number' || !Number.isSafeInteger(claims.iat) ||
      (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || !Number.isSafeInteger(claims.nbf)))) {
      return null
    }
    return {
      token, userId: claims.sub, sessionId: claims.sid, expiresAt: claims.exp,
      issuedAt: claims.iat, notBefore: typeof claims.nbf === 'number' ? claims.nbf : claims.iat,
    }
  } catch {
    return null
  }
}

/** Reject duplicate values for a name even if one of them looks like a valid JWT. */
export function parseClerkCookies(header: string): Map<string, string | null> {
  const cookies = new Map<string, string | null>()
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    const name = part.slice(0, separator).trim()
    const value = part.slice(separator + 1).trim()
    if (name.startsWith('__')) cookies.set(name, cookies.has(name) ? null : value)
  }
  return cookies
}

export async function inspectClerkCookies(header: string | null, key: string): Promise<ClerkCookieSelection> {
  const anonymous: ClerkCookieSelection = { session: null, mayRestore: false, hasSessionMarker: false }
  if (!header?.includes('__session') && !header?.includes('__client_uat')) return anonymous
  const issuer = clerkIssuerForKey(key)
  if (!issuer) return anonymous
  const suffix = await suffixFor(key)
  const cookies = parseClerkCookies(header)
  const ownState = suffix ? cookies.get(`${CLIENT_UAT}_${suffix}`) : undefined
  const ownToken = suffix ? cookies.get(`${SESSION_COOKIE}_${suffix}`) : undefined
  const plainToken = cookies.get(SESSION_COOKIE)
  const scoped = readSessionCookie(ownToken, issuer)
  const plain = readSessionCookie(plainToken, issuer)
  // The plain UAT is shared by sibling Clerk instances. A scoped token or marker
  // takes precedence. Without either, honor the state paired with the plain token.
  const state = ownState ?? (scoped === null ? cookies.get(CLIENT_UAT) : undefined)
  if (state === '0') return anonymous

  const hasSessionMarker = isSessionValue(state ?? undefined)
  const mayRestore = Boolean(scoped || plain || isSessionValue(ownState ?? undefined))
  if (ownState === null || ownToken === null || state === null ||
    (scoped && plain && (scoped.sessionId !== plain.sessionId || scoped.userId !== plain.userId))) {
    return { session: null, mayRestore, hasSessionMarker }
  }
  const session = scoped && (!plain || scoped.issuedAt >= plain.issuedAt) ? scoped : plain
  if (session && hasSessionMarker && session.issuedAt < Number(state)) {
    return { session: null, mayRestore: true, hasSessionMarker }
  }
  return { session, mayRestore, hasSessionMarker }
}

export function isFreshClerkSession(session: ClerkSessionCookie, now = Date.now() / 1000): boolean {
  return session.notBefore <= now && session.issuedAt <= now &&
    session.expiresAt > now + REQUEST_TIME_ALLOWANCE_SECONDS
}

/** Pass a single instance-scoped token to the API. */
export async function clerkSessionCookie(header: string | null, publishableKey: string): Promise<string | null> {
  const { session } = await inspectClerkCookies(header, publishableKey)
  return session ? `${SESSION_COOKIE}=${session.token}` : null
}
