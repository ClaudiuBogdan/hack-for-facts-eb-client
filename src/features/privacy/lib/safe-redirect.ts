import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'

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
    if (holdsPersonalCode(url, path)) return undefined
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
 * Every form of one value its readers may decode, the raw one first, at most three rounds deep (the router decodes a
 * query value again on the way back). Null when an escape is left unread — still encoded after the rounds, or behind
 * a lone `%` that stops the decoding: not read to the end, so refused.
 */
function decodedForms(value: string): readonly string[] | null {
  const forms = [value]
  let current = value
  for (let round = 0; round < MAX_DECODE_ROUNDS; round += 1) {
    let next: string
    try {
      next = decodeURIComponent(current)
    } catch {
      return /%[0-9a-f]{2}/iu.test(current) ? null : forms
    }
    if (next === current) return forms
    forms.push(next)
    current = next
  }
  return /%[0-9a-f]{2}/iu.test(current) ? null : forms
}

/** More digits than any CUI (10), in a row or once the separators between them are taken out, in any decoded form. */
function holdsLongDigitRun(part: string): boolean {
  const forms = decodedForms(part)
  if (forms === null) return true
  return forms.some((form) => PERSONAL_CODE_RUN.test(form) || PERSONAL_CODE_RUN.test(form.replace(CODE_SEPARATORS, '')))
}

/** The group route's own segment: its CUIs joined by dashes (`/entities/group/4267117-4505359`). */
const GROUP_CUIS_PATH = /^\/entities\/group\/([^/]+)\/?$/u

/**
 * A path segment: the same. The group route's segment of CUIs is read dash-piece by dash-piece, each a CUI of at most
 * ten digits; anywhere else a code split by dashes is still a code.
 */
function pathHoldsLongDigitRun(pathname: string): boolean {
  const group = GROUP_CUIS_PATH.exec(pathname)
  if (group) {
    const forms = decodedForms(group[1]!)
    return forms === null || forms.some((form) => form.split('-').some(holdsLongDigitRun))
  }
  return pathname.split('/').some(holdsLongDigitRun)
}

/**
 * The whole address in a row (the guard as it was), each path segment, each query key and value — as given, and as
 * the app's search codec writes them back on the way (it reads `59901014e5` as a number) — and the fragment, each
 * read on its own. Fail closed: a false alarm only costs the way back.
 */
function holdsPersonalCode(url: URL, path: string): boolean {
  if (PERSONAL_CODE_RUN.test(path)) return true
  if (pathHoldsLongDigitRun(url.pathname)) return true
  const query: string[] = [url.hash.slice(1)]
  try {
    for (const params of [url.searchParams, new URLSearchParams(stringifyAppSearch(parseAppSearch(url.search)))]) {
      for (const [key, value] of params) query.push(key, value)
    }
  } catch {
    return true
  }
  return query.some(holdsLongDigitRun)
}

export function isCookieSettingsPath(pathname: string): boolean {
  return pathname.replace(/\/+$/u, '').toLowerCase() === COOKIE_SETTINGS_PATH
}

