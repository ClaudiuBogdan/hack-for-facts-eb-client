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
    // Dot segments can normalise `/.//host` into a protocol-relative path.
    if (path.startsWith('//')) return undefined
    if (holdsPersonalCode(path)) return undefined
    if ((decodedForms(url.pathname) ?? [url.pathname]).some(isCookieSettingsPath)) return undefined
    return path
  } catch {
    return undefined
  }
}

const MAX_DECODE_ROUNDS = 3
/** What may sit between the digits of a code written by hand: a space (or `+`), a dot, a dash, an underscore. */
const CODE_SEPARATORS = /[\s+.\-_]/gu

/**
 * Every form of a value its readers may decode, the raw one first, at most three rounds deep (the router decodes a
 * query value again on the way back). Null when it is still encoded after them: not read to the end, so refused.
 */
function decodedForms(value: string): readonly string[] | null {
  const forms = [value]
  let current = value
  for (let round = 0; round < MAX_DECODE_ROUNDS; round += 1) {
    let next: string
    try {
      next = decodeURIComponent(current)
    } catch {
      return forms
    }
    if (next === current) return forms
    forms.push(next)
    current = next
  }
  return /%[0-9a-f]{2}/iu.test(current) ? null : forms
}

/**
 * More digits than any CUI (10) in any decoded form: in a row, or within one path segment or query value once its
 * separators are taken out (`599010-1401234`). Fail closed: a false alarm only costs the way back.
 */
function holdsPersonalCode(path: string): boolean {
  const forms = decodedForms(path)
  if (forms === null) return true
  return forms.some(
    (form) => PERSONAL_CODE_RUN.test(form) || form.split(/[/?&=#]/u).some((part) => PERSONAL_CODE_RUN.test(part.replace(CODE_SEPARATORS, ''))),
  )
}

/** The settings page's own path, in any case, with or without a trailing slash (the router matches it either way). */
export function isCookieSettingsPath(pathname: string): boolean {
  return pathname.replace(/\/+$/u, '').toLowerCase() === COOKIE_SETTINGS_PATH
}

