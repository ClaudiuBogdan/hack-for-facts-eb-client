import {
  ParliamentBillsListSearchSchema,
  ParliamentMembersListSearchSchema,
  ParliamentVotesListSearchSchema,
} from '@/schemas/parliament-search'

/**
 * Where the old Parliament addresses go (owner, 9 Dec 2026): the lists left `/parlament?tab=…` for their own
 * addresses, and every old address answers 301 in one hop.
 *
 *   /parlament?tab=voturi            → /parlament/voturi
 *   /parlament?tab=proiecte          → /parlament/proiecte
 *   /parlament?tab=grupuri | membri  → /parlament/grupuri
 *   /parlament/membri                → /parlament/grupuri
 *   /parlament?tab=<anything else>   → /parlament
 *
 * A list keeps the filters it reads, read by its own schema here, so a value it cannot read is dropped in this same
 * hop and the target validates to itself (the router would otherwise answer a second redirect that drops it). The
 * language (`lang`) is kept; every other key is left behind. The main page keeps only the language.
 *
 * Read by the route files' `beforeLoad`, so it is in the eager chunk: it imports the search schemas only
 * (`parliament-search.ts`), never the data schemas (`-route-tree-weight.test.ts`).
 */

export type ParliamentLegacyTarget =
  | { readonly to: '/parlament'; readonly search: Readonly<Record<string, unknown>> }
  | { readonly to: '/parlament/voturi' | '/parlament/proiecte' | '/parlament/grupuri'; readonly search: Readonly<Record<string, unknown>> }

type ListSchema = { readonly safeParse: (data: unknown) => { readonly success: boolean; readonly data?: unknown } }

/** The site's own key: the language. Nothing else of a page's address means anything on another Parliament page. */
export function parliamentSiteKeys(search: Readonly<Record<string, unknown>>): { lang?: string } {
  return typeof search.lang === 'string' ? { lang: search.lang } : {}
}

/**
 * A link's own keys and the language of the page it is on: `search={withParliamentSiteKeys({ chamber })}`. A link
 * with a plain search object (or none) drops `lang`, so an English reader lands on a Romanian page.
 */
export function withParliamentSiteKeys<const T extends Readonly<Record<string, unknown>>>(own: T) {
  return (previous: Readonly<Record<string, unknown>>): T & { lang?: string } => ({ ...own, ...parliamentSiteKeys(previous) })
}

/** The lists' free-text keys. The router reads `q=2024` as the number 2024, which a text field would drop. */
const TEXT_KEYS = ['q', 'grupVot', 'grup', 'judet'] as const

/** A number as the text it was typed as; a number too large to come back as typed is left alone (and dropped). */
function asText(value: unknown): unknown {
  return typeof value === 'number' && Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value)) ? String(value) : value
}

/** The free-text keys as text, a list of them included (`judet=[1,2]`); every other key as the router read it. */
function textKeysAsText(raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw }
  for (const key of TEXT_KEYS) {
    const value = raw[key]
    if (value !== undefined) out[key] = Array.isArray(value) ? value.map(asText) : asText(value)
  }
  return out
}

/** The keys a list reads, as its schema reads them, without the ones it dropped; then the language. */
function listSearch(schema: ListSchema, raw: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const parsed = schema.safeParse(textKeysAsText(raw))
  const kept = parsed.success && typeof parsed.data === 'object' && parsed.data !== null ? (parsed.data as Record<string, unknown>) : {}
  const defined = Object.fromEntries(Object.entries(kept).filter(([, value]) => value !== undefined))
  return { ...defined, ...parliamentSiteKeys(raw) }
}

/** `/parlament/membri` and the members tab: the members list, with its filters and `find`. */
export function parliamentMembersTarget(search: Readonly<Record<string, unknown>>): ParliamentLegacyTarget {
  return { to: '/parlament/grupuri', search: listSearch(ParliamentMembersListSearchSchema, search) }
}

/**
 * The target of an old `/parlament?tab=…` address, or `undefined` when the address names no tab (the main page
 * itself). Any `tab` counts, an empty or a non-string one too: such an address is not the main page's own.
 */
export function parliamentLegacyTabTarget(search: Readonly<Record<string, unknown>>): ParliamentLegacyTarget | undefined {
  if (!('tab' in search) || search.tab === undefined) return undefined
  switch (search.tab) {
    case 'voturi':
      return { to: '/parlament/voturi', search: listSearch(ParliamentVotesListSearchSchema, search) }
    case 'proiecte':
      return { to: '/parlament/proiecte', search: listSearch(ParliamentBillsListSearchSchema, search) }
    case 'grupuri':
    case 'membri':
      return parliamentMembersTarget(search)
    default:
      return { to: '/parlament', search: parliamentSiteKeys(search) }
  }
}
