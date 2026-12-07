/**
 * Where the cookie settings page may send a reader back to.
 *
 * Only a same-origin path: the value is resolved against a throwaway origin
 * and must stay on it, which rejects `//host`, `/\\host` (browsers read the
 * backslash as a slash) and absolute URLs. The normalised path is returned
 * rather than the raw string, so what the router is handed always parses —
 * a raw `/\\[` passed a prefix check and then threw inside navigation.
 *
 * Never an address holding more digits in a row than any CUI (10): that can
 * only be a personal code typed into the URL (PRJ-DMHY, CSEO-033), and such an
 * address is a 404 anyway. Never the settings page itself, so its way back
 * cannot nest inside its own (gsc-duplicates-20261207).
 */
const PROBE_ORIGIN = 'http://redirect.invalid'
const PERSONAL_CODE_RUN = /[0-9]{11,}/u
export const COOKIE_SETTINGS_PATH = '/cookies'

export function sanitizeRedirect(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('/')) return undefined
  if (value.startsWith('//') || value.startsWith('/\\')) return undefined
  try {
    const url = new URL(value, PROBE_ORIGIN)
    if (url.origin !== PROBE_ORIGIN) return undefined
    const path = `${url.pathname}${url.search}${url.hash}`
    if (PERSONAL_CODE_RUN.test(path) || PERSONAL_CODE_RUN.test(safeDecode(path))) return undefined
    if (isCookieSettingsPath(url.pathname)) return undefined
    return path
  } catch {
    return undefined
  }
}

/** The settings page's own path, in any case, with or without a trailing slash (the router matches it either way). */
export function isCookieSettingsPath(pathname: string): boolean {
  return pathname.replace(/\/+$/u, '').toLowerCase() === COOKIE_SETTINGS_PATH
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
