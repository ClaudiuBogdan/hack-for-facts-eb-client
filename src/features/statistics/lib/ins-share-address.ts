import { insSourceDimensionCodeSchema, insSourceMemberCodeSchema } from '@/lib/ins/source-contract'
import { parseSourceUnit } from '@/lib/ins/source-pins'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { parseTerritoryPin, territoryPinToEntity } from './dataset-selection'

/** An INS dataset code as the sitemap admits it (`child-sitemaps.ts`): the only codes an image or a sitemap names. */
export const INS_DATASET_CODE = /^[A-Z0-9][A-Z0-9_.-]{0,63}$/u

/** No address the image serves holds 11 or more digits in a row: a CNP has 13 (the sitemap's own rule, root's). */
const LONG_DIGIT_RUN = /[0-9]{11,}/u

/** A code the sitemap would list: its pattern, and no long digit run (review finding 1). */
export function insDatasetCodeAdmissible(code: string): boolean {
  return INS_DATASET_CODE.test(code) && !LONG_DIGIT_RUN.test(code)
}

/** The page's address keys that change what it shows, in the one order the image address and its cache key use. */
export const INS_SHARE_VIEW_KEYS = ['teritoriu', 'clasificari', 'unitate', 'frecventa', 'din', 'pana'] as const
export type InsShareViewKey = (typeof INS_SHARE_VIEW_KEYS)[number]
export type InsShareViewSearch = Partial<Record<InsShareViewKey, unknown>>

const CADENCES = new Set(['ANNUAL', 'QUARTERLY', 'MONTHLY'])
const year = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 1900 && value <= 2100 ? value : undefined)

/**
 * The view keys of a parsed address, in `INS_SHARE_VIEW_KEYS` order, each checked for its syntax before anything is
 * read. Null when an identity key fails it (a territory, a classification pin or a unit the page could never read):
 * the image is then the static one, with no read and no cache key. A cadence or a year the page drops is dropped here
 * too, as the page's own schema drops it.
 */
export function insShareViewSearch(search: Readonly<Record<string, unknown>>): InsShareViewSearch | null {
  const { teritoriu, clasificari, unitate } = search
  if (teritoriu !== undefined && !validTerritory(teritoriu)) return null
  if (clasificari !== undefined && !validPins(clasificari)) return null
  // The page's own unit rule: a member code, or a bare number the router decoded (review finding 4).
  if (unitate !== undefined && parseSourceUnit(unitate) === null) return null
  const frecventa = typeof search.frecventa === 'string' && CADENCES.has(search.frecventa) ? search.frecventa : undefined
  const values: InsShareViewSearch = { teritoriu, clasificari, unitate, frecventa, din: year(search.din), pana: year(search.pana) }
  const ordered: InsShareViewSearch = {}
  for (const key of INS_SHARE_VIEW_KEYS) if (values[key] !== undefined) ordered[key] = values[key]
  return ordered
}

/**
 * A territory the page reads (`territoryPinToEntity`: a county in either case, a NUTS code, a SIRUTA written either
 * way), with a SIRUTA at INS's six digits at most (review finding 3).
 */
function validTerritory(value: unknown): boolean {
  const entity = territoryPinToEntity(parseTerritoryPin(value))
  if (entity === null) return false
  const siruta = (entity as { readonly sirutaCode?: string }).sirutaCode
  return siruta === undefined || /^[1-9][0-9]{0,5}$/u.test(siruta)
}

/** At most seven `D<n>:<member>` pins, one per axis, each a source dimension and member code (`parseSourcePins`). */
function validPins(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > 7) return false
  const axes = new Set<string>()
  return value.every((pin) => {
    const parts = typeof pin === 'string' ? pin.split(':') : []
    // One member per axis, as `parseSourcePins` requires (review finding 4).
    if (parts.length !== 2 || axes.has(parts[0]!)) return false
    axes.add(parts[0]!)
    return insSourceDimensionCodeSchema.safeParse(parts[0]).success && insSourceMemberCodeSchema.safeParse(parts[1]).success
  })
}

/** The source's last update as `YYYY-MM-DD`, the image address's `v`; anything else is no date. */
export function insSourceUpdate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/u.test(value) ? value.slice(0, 10) : null
}

/**
 * The page's share image: its view keys in their one order, `lang=en` only from the page's own address
 * (`shareImageLang`), the source update the image is current for, and the image version. Null for an address whose
 * view the image would refuse: the head then keeps the generic image.
 */
export function insDatasetShareImageUrl(input: {
  readonly siteUrl: string
  readonly code: string
  readonly search: Readonly<Record<string, unknown>>
  readonly lang: 'en' | undefined
  readonly updated: string | null
}): string | null {
  const view = insShareViewSearch(input.search)
  if (view === null) return null
  const query = stringifyAppSearch({ ...view, ...(input.lang ? { lang: input.lang } : {}), ...(input.updated ? { v: input.updated } : {}), iv: SHARE_IMAGE_VERSIONS['ins-dataset'] })
  return `${input.siteUrl}/ins/seturi/${encodeURIComponent(input.code.toUpperCase())}/share-image.png${query.startsWith('?') ? query : `?${query}`}`
}
