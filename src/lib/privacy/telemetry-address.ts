import { sanitizeJusticeEventProperties, sanitizeJusticeTelemetryString } from './sensitive-route-sanitizer'

/**
 * TEL-001, PostHog back on (owner, 11 December 2026): the only way a page address leaves for PostHog.
 *
 * An address becomes its origin, the router's route template (`/companies/$cui`) and three campaign tags of a fixed
 * shape. Another site's address keeps its origin only. One route keeps its own code: a public institution's budget page
 * (`/entities/$cui`, digits only), so the owner can see which institutions are read. `/procurement/institutions/$cui` does
 * not: the site also links companies and NGOs there (owner, second ruling, 11 December 2026).
 * Nothing of the input is copied through: the output is built from route definitions, those two codes after their
 * digit check, and the tags after theirs. These functions never throw.
 *
 * See docs/issues/TEL-001-party-codes-in-telemetry.md (*PostHog back on*).
 */

export type TelemetryRouteMatch = {
  readonly routeId: string
  readonly fullPath: string
  readonly params: Readonly<Record<string, string>>
}

export type TelemetryRouteMatcher = ((pathname: string) => TelemetryRouteMatch | null) | null

let matcher: TelemetryRouteMatcher = null

/** The browser router registers its matcher at creation (`src/router.tsx`). Returns the matcher it replaces. */
export function registerTelemetryRouteMatcher(next: TelemetryRouteMatcher): TelemetryRouteMatcher {
  const previous = matcher
  matcher = next
  return previous
}

const UNMATCHED = '/(unmatched)'
const UNREADABLE = '/(error)'
/** The public institutions' route whose own code the owner chose to keep: only public bodies are ever linked there. */
const INSTITUTION_ROUTES: ReadonlySet<string> = new Set(['/entities/$cui'])
const INSTITUTION_CODE = /^[0-9]{1,10}$/u
/** What a route definition's path is made of; anything else is not a template. */
const TEMPLATE = /^\/[A-Za-z0-9/_.$()-]*$/u
const ROOT_ROUTE_ID = '__root__'

const segments = (path: string): number => path.split('/').filter(Boolean).length

/** A path as its route template, or `/(unmatched)`; on any error `/(error)`. */
export function telemetryPath(pathname: string): string {
  try {
    if (!matcher) return UNMATCHED
    // Read as a browser reads it: dot segments, backslashes, tabs and newlines resolved, query and fragment set apart.
    const path = new URL(pathname, 'https://telemetry.invalid/').pathname
    const match = matcher(path)
    // The router matches fuzzily: a path no page has comes back as its nearest page, marked by a `**` param (review A).
    if (!match || match.routeId === ROOT_ROUTE_ID || '**' in match.params) return UNMATCHED
    const template = match.fullPath.length > 1 ? match.fullPath.replace(/\/+$/u, '') : match.fullPath
    if (!TEMPLATE.test(template)) return UNMATCHED
    // Only on the institution's own page: the router also answers a deeper path no page has with this route (review B, finding 3).
    if (INSTITUTION_ROUTES.has(template) && segments(path) === segments(template)) {
      const code = match.params.cui
      if (typeof code === 'string' && INSTITUTION_CODE.test(code)) return template.replace('$cui', code)
    }
    return template
  } catch {
    return UNREADABLE
  }
}

const CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const
const CAMPAIGN_VALUE = /^[a-z0-9_-]{1,40}$/u

/**
 * A campaign tag the owner allows: a short lowercase tag with no long digit run. At most four digits in all, so a year
 * passes (`winter2026`) and a code split by separators does not (`1483_7428`; review B, finding 2).
 */
function isCampaignValue(value: unknown): value is string {
  return typeof value === 'string' && CAMPAIGN_VALUE.test(value) && (value.match(/[0-9]/gu)?.length ?? 0) <= 4
}

function campaignQuery(params: URLSearchParams): string {
  const kept = new URLSearchParams()
  for (const key of CAMPAIGN_KEYS) {
    const values = params.getAll(key)
    if (values.length === 1 && isCampaignValue(values[0])) kept.set(key, values[0])
  }
  return kept.toString()
}

function currentOrigin(): string {
  return typeof window === 'undefined' ? '' : window.location.origin
}

/**
 * An address as PostHog may see it: same origin → origin, template, allowed tags; another site → its origin;
 * anything else, or anything unreadable → the origin plus `/(error)`.
 */
export function telemetryAddress(url: string, origin: string = currentOrigin()): string {
  try {
    const parsed = new URL(url, `${origin}/`)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return `${origin}${UNREADABLE}`
    // Another site: its origin only; one whose host holds a code (`ro14837428.example.com`) is not sent at all.
    if (parsed.origin !== origin) return /[0-9]{5,}/u.test(parsed.host) ? `${origin}${UNREADABLE}` : parsed.origin
    const query = campaignQuery(parsed.searchParams)
    return `${origin}${telemetryPath(parsed.pathname)}${query ? `?${query}` : ''}`
  } catch {
    return `${origin}${UNREADABLE}`
  }
}

// ── PostHog's properties ─────────────────────────────────────────────────────────────────────────────────────────────

/** posthog-js 1.408's campaign and click-id parameters (`mn`), copied from the address into properties. */
const CLICK_IDS: ReadonlySet<string> = new Set(['gad_source', 'mc_cid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'twclid', 'li_fat_id', 'igshid', 'ttclid', 'rdt_cid', 'epik', 'qclid', 'sccid', 'irclid', '_kx'])
// A filter's hash too: over the whole filter, it gives back a code that differs from the defaults (TEL-001 verify review). And
// a chart's or series' id: a chart built from a link takes a hash of an institution's code or a filter as its id (owner,
// 11 December 2026, after the third review); the events keep their action names and counts.
const DROPPED: ReadonlySet<string> = new Set(['title', 'ph_keyword', 'keyword', 'search_keyword', 'filter_hash', 'chart_id', 'new_chart_id', 'series_id'])

/** A property's name without the SDK's prefixes (`$initial_utm_source` → `utm_source`, `$session_entry_url` → `url`). */
function baseOf(key: string): string {
  return key.replace(/^\$/u, '').replace(/^(?:initial_|session_entry_)/u, '').replace(/^\$/u, '')
}

type Rule = 'address' | 'path' | 'campaign' | 'drop' | 'person' | null

function ruleOf(key: string, inPersonInfo: boolean): Rule {
  if (inPersonInfo && (key === 'u' || key === 'r')) return 'address'
  const base = baseOf(key)
  if (base === 'person_info') return 'person'
  if (base === 'url' || base.endsWith('_url') || base.endsWith('href') || base === 'referrer' || base.endsWith('_referrer')) return 'address'
  if (base === 'pathname' || base.endsWith('_pathname')) return 'path'
  if (DROPPED.has(base)) return 'drop'
  if (base.startsWith('utm_') || CLICK_IDS.has(base)) return 'campaign'
  return null
}

/** A value this module decided: the free-text scrub that runs after it never sees it (it would mask an institution's code). */
class Decided {
  readonly #value: string
  constructor(value: string) {
    this.#value = value
  }
  get value(): string {
    return this.#value
  }
}

const ABSOLUTE = /^https?:\/\/\S+$/iu
const PATH = /^\/\S*$/u
/**
 * An address inside longer text, in one pass so a URL is never read again as a path: a whole URL, or a root path after a
 * space, quote, bracket or separator. A tab or line break followed by more of the address is part of it (a browser strips
 * them from an address); the text around it keeps its own.
 */
// An apostrophe is part of an address (`/suppliers/'14837428'` ends at the space, not before the code); a double quote ends it.
const ADDRESS_CHAR = String.raw`[^\s"<>()[\]{}\x60]`
const EMBEDDED = new RegExp(
  String.raw`(https?:\/\/(?:${ADDRESS_CHAR}|[\t\r\n]+(?=${ADDRESS_CHAR}))+)|(^|[\s"'([{=,:;])(\/(?:${ADDRESS_CHAR}|[\t\r\n]+(?=${ADDRESS_CHAR}))*)`,
  'giu',
)
/** A key that is an address or holds a code is not sent (review B, finding 4): the SDK's and the app's keys are fixed names. */
const UNSENDABLE_KEY = /[/\\]|https?:|[0-9]{5,}/iu
/** A random id (the SDK's uuid, session, window and page-view ids; a chart's id): whole, so the long-digit mask cannot break it. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
const MAX_DEPTH = 10

function addressOf(value: string, origin: string): string {
  return ABSOLUTE.test(value) ? telemetryAddress(value, origin) : telemetryPath(value)
}

/** First pass: every field this module knows, by its name, at any depth; and any other string that is wholly an address. */
function decide(value: unknown, origin: string, depth: number, inPersonInfo: boolean): unknown {
  if (depth > MAX_DEPTH) return undefined
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'string' ? decideString(item, origin) : decide(item, origin, depth + 1, false)))
  if (!value || typeof value !== 'object' || value instanceof Date || value instanceof RegExp) return value
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (UNSENDABLE_KEY.test(key)) continue
    const rule = ruleOf(key, inPersonInfo)
    if (rule === 'drop') continue
    if (rule === 'address') {
      if (entry === '$direct' || entry === '') out[key] = new Decided(entry)
      else if (typeof entry === 'string') out[key] = new Decided(telemetryAddress(entry, origin))
      continue
    }
    if (rule === 'path') {
      if (typeof entry === 'string') out[key] = new Decided(ABSOLUTE.test(entry) ? new URL(telemetryAddress(entry, origin), 'https://telemetry.invalid/').pathname : telemetryPath(entry))
      continue
    }
    if (rule === 'campaign') {
      if (CAMPAIGN_KEYS.includes(baseOf(key) as (typeof CAMPAIGN_KEYS)[number]) && isCampaignValue(entry)) out[key] = new Decided(entry)
      continue
    }
    const next = typeof entry === 'string' ? decideString(entry, origin) : decide(entry, origin, depth + 1, rule === 'person')
    if (next !== undefined) out[key] = next
  }
  return out
}

function decideString(value: string, origin: string): unknown {
  if (UUID.test(value)) return new Decided(value)
  if (ABSOLUTE.test(value) || PATH.test(value)) return new Decided(addressOf(value, origin))
  // An address inside longer text (an error message, a log line): each one as its template, read through up to three
  // layers of escapes; the free-text scrubs then read the rest.
  let text = value
  for (let layer = 0; layer < 3 && /%(?:2f|5c|3a)/iu.test(text); layer += 1) {
    try {
      text = decodeURIComponent(text)
    } catch {
      break
    }
  }
  // Backslashes are slashes, as a browser reads an address.
  text = text.replace(/\\/gu, '/')
  // The whole value an address once a tab or line break inside a word is taken out (a browser would): one template. Only
  // this test joins the text; what the free-text scrubs read keeps its line breaks (their word boundaries stand on them).
  const whole = text.replace(/(?<=\S)[\t\r\n]+(?=\S)/gu, '').trim()
  if (ABSOLUTE.test(whole) || PATH.test(whole)) return new Decided(addressOf(whole, origin))
  // The free-text scrubs first, while every word boundary still stands: an address running on across a line break would
  // otherwise swallow the next line's label ("…/api/x\nCUI 14837428") before the named-code scrub reads it (verify review).
  text = sanitizeJusticeTelemetryString(text)
  const mapped = text.replace(EMBEDDED, (_match, url: string | undefined, before: string | undefined, path: string | undefined) =>
    url !== undefined ? telemetryAddress(url, origin) : `${before ?? ''}${telemetryPath(path ?? '/')}`,
  )
  return mapped === text && text === value ? value : mapped
}

/** Last pass: each decided value back to its text. */
function settle(value: unknown, depth: number): unknown {
  if (value instanceof Decided) return value.value
  if (depth > MAX_DEPTH + 2) return undefined
  if (Array.isArray(value)) return value.map((item) => settle(item, depth + 1))
  if (!value || typeof value !== 'object' || value instanceof Date || value instanceof RegExp) return value
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const next = settle(entry, depth + 1)
    if (next !== undefined) out[key] = next
  }
  return out
}

/**
 * PostHog's properties as they may leave (an event, its `$set` / `$set_once`, or a whole request body):
 * - every address field by its name, at any depth: `$current_url`, `$pathname`, the previous page, every `$initial_*` and
 *   session-entry field, the referrer, `$initial_person_info`'s `u` and `r`;
 * - the page title and a referrer's search keyword dropped;
 * - of the campaign and click-id fields, only the three tags, of their shape;
 * - any other string that is wholly an address, as one;
 * - everything else through the free-text scrubs (justice, party codes, search terms, personal codes).
 * Never throws: what cannot be read is not sent.
 */
export function routeSafeProperties<T extends Record<string, unknown>>(properties: T, origin: string = currentOrigin()): T {
  try {
    const decided = decide(properties, origin, 0, false) as Record<string, unknown>
    // The free-text scrubs leave a decided value alone: it is an object with nothing they read.
    return settle(sanitizeJusticeEventProperties(decided), 0) as T
  } catch {
    return {} as T
  }
}

/** A single value (a request body that is not an object): as `routeSafeProperties` reads one. */
export function routeSafeValue(value: unknown, origin: string = currentOrigin()): unknown {
  return routeSafeProperties({ value }, origin).value
}
