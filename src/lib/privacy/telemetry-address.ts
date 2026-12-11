import { sanitizeJusticeEventProperties } from './sensitive-route-sanitizer'

/**
 * TEL-001, PostHog back on (owner, 11 December 2026): the only way a page address leaves for PostHog.
 *
 * An address becomes its origin, the router's route template (`/companies/$cui`) and three campaign tags of a fixed
 * shape. Another site's address keeps its origin only. Two routes keep their own code: a public institution's
 * (`/entities/$cui`, `/procurement/institutions/$cui`, digits only), so the owner can see which institutions are read.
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
/** The public institutions' routes, whose own code the owner chose to keep. */
const INSTITUTION_ROUTES: ReadonlySet<string> = new Set(['/entities/$cui', '/procurement/institutions/$cui'])
const INSTITUTION_CODE = /^[0-9]{1,10}$/u
/** What a route definition's path is made of; anything else is not a template. */
const TEMPLATE = /^\/[A-Za-z0-9/_.$()-]*$/u
const ROOT_ROUTE_ID = '__root__'

/** A path as its route template, or `/(unmatched)`; on any error `/(error)`. */
export function telemetryPath(pathname: string): string {
  try {
    if (!matcher) return UNMATCHED
    // Read as a browser reads it: dot segments, backslashes, tabs and newlines resolved, query and fragment set apart.
    const path = new URL(pathname, 'https://telemetry.invalid/').pathname
    const match = matcher(path)
    if (!match || match.routeId === ROOT_ROUTE_ID) return UNMATCHED
    const template = match.fullPath.length > 1 ? match.fullPath.replace(/\/+$/u, '') : match.fullPath
    if (!TEMPLATE.test(template)) return UNMATCHED
    if (INSTITUTION_ROUTES.has(template)) {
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

/** A campaign tag the owner allows: a short lowercase tag, with no run of five digits or more. */
function isCampaignValue(value: unknown): value is string {
  return typeof value === 'string' && CAMPAIGN_VALUE.test(value) && !/[0-9]{5,}/u.test(value)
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
    if (parsed.origin !== origin) return parsed.origin
    const query = campaignQuery(parsed.searchParams)
    return `${origin}${telemetryPath(parsed.pathname)}${query ? `?${query}` : ''}`
  } catch {
    return `${origin}${UNREADABLE}`
  }
}

// ── PostHog's properties ─────────────────────────────────────────────────────────────────────────────────────────────

/** posthog-js 1.408's campaign and click-id parameters (`mn`), copied from the address into properties. */
const CLICK_IDS: ReadonlySet<string> = new Set(['gad_source', 'mc_cid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'fbclid', 'msclkid', 'twclid', 'li_fat_id', 'igshid', 'ttclid', 'rdt_cid', 'epik', 'qclid', 'sccid', 'irclid', '_kx'])
const DROPPED: ReadonlySet<string> = new Set(['title', 'ph_keyword', 'keyword', 'search_keyword'])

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
  return ABSOLUTE.test(value) || PATH.test(value) ? new Decided(addressOf(value, origin)) : value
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
