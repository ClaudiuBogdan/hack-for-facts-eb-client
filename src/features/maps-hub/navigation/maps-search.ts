import { useLingui } from '@lingui/react'
import { textSearchValue } from '@/lib/router-search'

/** What every link of the maps pages carries for the language: `lang=en` for an English reader, nothing in Romanian. */
export type MapsLangSearch = { readonly lang?: 'en' }

const ENGLISH: MapsLangSearch = { lang: 'en' }
const ROMANIAN: MapsLangSearch = {}

/** The same object for a language each time, so it can stand in a memo's or an effect's dependencies. */
export function mapsLangSearch(locale: string | null | undefined): MapsLangSearch {
  return locale === 'en' ? ENGLISH : ROMANIAN
}

export function useMapsLangSearch(): MapsLangSearch {
  return mapsLangSearch(useLingui().i18n.locale)
}

/** Rows a list shows at first, and the step of „show more” (`n`). */
export const MAPS_LIST_PAGE = 20

export interface MapsHubSearch {
  readonly q?: string
  readonly sort?: 'name'
  readonly n?: number
}

export interface SeriesHubSearch extends MapsHubSearch {
  readonly scope?: 'public'
}

export interface SeriesPageSearch {
  readonly draftId?: string
  readonly cloneRef?: string
  readonly from?: string
  readonly vq?: string
  readonly county?: string
  readonly filled?: 0 | 1
  readonly valuesView?: 'table' | 'map'
  readonly details?: 1
  readonly import?: 1
}

const TEXT_MAX_LENGTH = 200

type Reader = (value: unknown) => unknown

/**
 * Text as typed. A whole number the router parsed from the address (`q=2024`) is read back as its text; any other
 * number has already lost it (`1.50` → 1.5), so it is unreadable.
 */
const readText: Reader = (value) => {
  const text = textSearchValue(value)
  return typeof text === 'string' && text.trim().length > 0 && text.length <= TEXT_MAX_LENGTH ? text : undefined
}

/**
 * The app mints draft ids as UUIDs, never numbers: a numeric one (`draftId=123`, or its quoted form) is unreadable,
 * and the page starts a fresh draft as it does for a missing id. No draft address is written as a quoted number.
 */
const readDraftId: Reader = (value) => {
  if (typeof value !== 'string' || Number.isFinite(Number(value))) return undefined
  return readText(value)
}

const readPageSize: Reader = (value) =>
  typeof value === 'number' && Number.isInteger(value) && value >= MAPS_LIST_PAGE && value % MAPS_LIST_PAGE === 0 ? value : undefined

const oneOf =
  (...allowed: readonly unknown[]): Reader =>
  (value) =>
    allowed.includes(value) ? value : undefined

/**
 * The keys of the maps pages, one vocabulary for all of them: a value a key cannot hold is dropped on every maps
 * route, so an address carried from one page to another never reaches a page as garbage.
 */
const READERS: Readonly<Record<string, Reader>> = {
  q: readText,
  sort: oneOf('name'),
  n: readPageSize,
  scope: oneOf('public'),
  draftId: readDraftId,
  cloneRef: readText,
  from: readText,
  vq: readText,
  county: readText,
  filled: oneOf(0, 1),
  valuesView: oneOf('table', 'map'),
  details: oneOf(1),
  import: oneOf(1),
}

/**
 * Never throws (a throw in `validateSearch` fails the server's response). Every key it is given comes back: `lang`, the
 * map viewport and an old editor link's state as they are, a maps key as read. A maps key it cannot read comes back
 * as `undefined`, not left out: the router merges a route's search over its parent's (the root's is passthrough), so a
 * missing key would return with its raw value, on the page and in the address (see `src/lib/route-contract.ts`).
 * A page reads such a key with `search.n ?? default`, never `{ ...defaults, ...search }`.
 */
export function readMapsSearch(raw: Record<string, unknown>): Record<string, unknown> {
  const search: Record<string, unknown> = {}
  if (typeof raw !== 'object' || raw === null) return search
  for (const [key, value] of Object.entries(raw)) {
    const reader = Object.prototype.hasOwnProperty.call(READERS, key) ? READERS[key] : undefined
    search[key] = reader ? reader(value) : value
  }
  return search
}

export function validateMapsHubSearch(raw: Record<string, unknown>): Record<string, unknown> & MapsHubSearch {
  return readMapsSearch(raw)
}

export function validateSeriesHubSearch(raw: Record<string, unknown>): Record<string, unknown> & SeriesHubSearch {
  return readMapsSearch(raw)
}

export function validateSeriesPageSearch(raw: Record<string, unknown>): Record<string, unknown> & SeriesPageSearch {
  return readMapsSearch(raw)
}

export function validateNewMapSearch(raw: Record<string, unknown>): Record<string, unknown> & { readonly cloneRef?: string; readonly state?: unknown } {
  return readMapsSearch(raw)
}

const HUB_PATHS = new Set(['/maps/editor', '/maps/datasets'])

/** The two tabs of the hub, `/maps/editor` and `/maps/datasets`, with or without the trailing slash. */
export function isMapsHubPath(pathname: string): boolean {
  return HUB_PATHS.has(pathname.endsWith('/') ? pathname.slice(0, -1) : pathname)
}
