/**
 * Whether this browser holds a Clerk session, read from Clerk's own
 * `__client_uat` cookie without loading Clerk.
 *
 * Clerk keeps the cookie readable by the page: absent before Clerk ever ran,
 * `0` when signed out, the session's Unix time when signed in. Clerk writes it
 * on the registrable domain (`.transparenta.eu`), so every Clerk instance there
 * shares the plain name; the copy suffixed for this instance is the one that
 * speaks for this app. See docs/performance/2026-11-17-landing/clerk-on-demand.md.
 */

const COOKIE_PREFIX = '__client_uat'

export type SessionHint = 'signed-in' | 'signed-out'

/** The value of one cookie in a `document.cookie` string, or `undefined`. */
export function readCookie(cookieString: string, name: string): string | undefined {
  for (const part of cookieString.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim()
    }
  }
  return undefined
}

/** A `__client_uat` value means a session when it is a positive number. */
export function isSessionValue(value: string | undefined): boolean {
  if (value === undefined) return false
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds > 0
}

/**
 * Clerk's cookie suffix for a publishable key: the first 8 characters of
 * base64url(SHA-1(key)). `null` when the browser has no `crypto.subtle`
 * (plain `http` on a non-local host).
 */
export async function clerkCookieSuffix(publishableKey: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) return null
  const digest = await subtle.digest('SHA-1', new TextEncoder().encode(publishableKey))
  let binary = ''
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 8)
}

/**
 * A hint only starts Clerk. Its instance marker wins, including an explicit
 * sign-out. Older sessions sometimes have only the plain Clerk cookie pair.
 * In that case the SDK can determine which instance the session belongs to.
 * The app never decodes or sends the cookie value.
 */
export function sessionHintFromCookies(cookieString: string, suffix: string | null): SessionHint {
  if (suffix) {
    const marker = readCookie(cookieString, `${COOKIE_PREFIX}_${suffix}`)
    if (marker !== undefined) return isSessionValue(marker) ? 'signed-in' : 'signed-out'
    const hasScopedSession = Boolean(readCookie(cookieString, `__session_${suffix}`))
    const hasPlainSession = isSessionValue(readCookie(cookieString, COOKIE_PREFIX)) && Boolean(readCookie(cookieString, '__session'))
    return hasScopedSession || hasPlainSession ? 'signed-in' : 'signed-out'
  }
  for (const part of cookieString.split(';')) {
    const separator = part.indexOf('=')
    if (separator === -1) continue
    const name = part.slice(0, separator).trim()
    if ((name === COOKIE_PREFIX || name.startsWith(`${COOKIE_PREFIX}_`)) && isSessionValue(part.slice(separator + 1).trim())) {
      return 'signed-in'
    }
  }
  return 'signed-out'
}

const suffixes = new Map<string, Promise<string | null>>()

export function suffixFor(publishableKey: string): Promise<string | null> {
  let suffix = suffixes.get(publishableKey)
  if (!suffix) {
    suffix = clerkCookieSuffix(publishableKey).catch(() => null)
    suffixes.set(publishableKey, suffix)
  }
  return suffix
}

/** Reads the hint for this browser now. Browser only. */
export async function readSessionHint(publishableKey: string): Promise<SessionHint> {
  const suffix = await suffixFor(publishableKey)
  return sessionHintFromCookies(document.cookie, suffix)
}
