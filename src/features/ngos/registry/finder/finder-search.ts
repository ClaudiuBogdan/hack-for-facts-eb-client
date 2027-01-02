import { REGISTRY_STATUS_VALUE } from '@/features/ngos/hub/registry-figures'
import type { NgoRegistrySummary } from '@/features/ngos/hub/registry-summary-types'
import { normalizeNgoCui } from '@/features/ngos/lib/normalize-ngo-cui'
import { FINDER_KEYS } from '@/lib/privacy/ngo-finder-filters'
import { EMPTY_QUERY, searchOf, type RegistryQuery } from '../model'
import { siteKeys } from '../registry-search'
import { withoutFinderKeys } from './finder-access'
import { ACTIVITIES, TRENDS, type Activity, type Trend } from './finder-contract'
import type { Relation } from './own-list/own-list'

/**
 * The advanced filters and their address: the plain question's six keys
 * plus the eight below. The server never reads these: `validateRegistrySearch`
 * does not know them, so the page's HTML is the same with and without them,
 * and only the browser, once the API has said yes, puts them to use.
 *
 * What may stand in an address: a fiscal code of 2 to 10 digits, a
 * locality's name, values from the closed lists, and the ids of the user's
 * own labels, never the labels. Anything else is not written, not sent and
 * not shown back.
 */

/** The income bands, in lei, both ends included; the API gets the two bounds. */
const INCOME_BOUNDS = {
  zero: { gte: '0', lte: '0' },
  'under-10k': { gte: '0.01', lte: '9999.99' },
  '10k-100k': { gte: '10000', lte: '99999.99' },
  '100k-1m': { gte: '100000', lte: '999999.99' },
  '1m-10m': { gte: '1000000', lte: '9999999.99' },
  'over-10m': { gte: '10000000' },
} as const
export type IncomeBand = keyof typeof INCOME_BOUNDS
export const INCOME_BANDS = Object.keys(INCOME_BOUNDS) as readonly IncomeBand[]

export interface FinderFilters {
  /** Digits only, without `RO`. */
  readonly cui: string | null
  /** The county's neighbours too; only ever with a county. */
  readonly neighbours: boolean
  readonly locality: string | null
  readonly income: IncomeBand | null
  readonly trend: Trend | null
  /** Any of these levels; none is every level. */
  readonly activity: readonly Activity[]
  /** Any of these relations to the user's own list; none is every one. Only ever with a list. */
  readonly relation: readonly Relation[]
  /** Without the six groups (`SPECIAL_GROUPS`), which the list holds at first. */
  readonly hideGroups: boolean
}

export type FinderQuery = RegistryQuery & FinderFilters

export const EMPTY_FILTERS: FinderFilters = { cui: null, neighbours: false, locality: null, income: null, trend: null, activity: [], relation: [], hideGroups: false }
export const EMPTY_FINDER: FinderQuery = { ...EMPTY_QUERY, ...EMPTY_FILTERS }

/** A fiscal code as typed or as the address holds it (which reads digits as a number); null for anything that is none. */
export function finderCuiOf(value: unknown): string | null {
  const digits = normalizeNgoCui(String(value ?? '')) ?? ''
  const code = digits.replace(/^0+/u, '')
  return digits.length <= 10 && code.length >= 2 ? code : null
}

/** A locality's name: a letter first, or a day („23 August"), and never three digits together, so no code fits in it. */
export function localityOf(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : ''
  return /^(?:\d{1,2} )?\p{L}[\p{L}\d .,'’()-]{1,59}$/u.test(text) && !/\d{3}/u.test(text) ? text : null
}

const oneOf = <T extends string>(values: readonly T[], value: unknown): T | null => values.find((known) => known === value) ?? null

const isSet = (value: unknown): boolean => value !== undefined && value !== null && value !== ''

/** The advanced filters an address holds, read against the user's own list, and whether some of them could not be used. */
export function filtersOf(search: Record<string, unknown>, county: string | null, relations: readonly Relation[]): { readonly filters: FinderFilters; readonly unused: boolean } {
  const listOf = (value: unknown) => (typeof value === 'string' ? value.split(',') : [])
  const [levels, related] = [listOf(search.activity), listOf(search.relation)]
  const filters: FinderFilters = {
    cui: finderCuiOf(search.cui),
    neighbours: search.neighbours === 'yes' && county !== null,
    locality: localityOf(search.locality),
    income: oneOf(INCOME_BANDS, search.income),
    trend: oneOf(TRENDS, search.trend),
    activity: ACTIVITIES.filter((level) => levels.includes(level)),
    relation: relations.filter(({ id }) => related.includes(id)),
    hideGroups: search.groups === 'hidden',
  }
  const read = finderSearchOf({ ...EMPTY_FINDER, ...filters })
  const unused =
    FINDER_KEYS.some((key) => isSet(search[key]) && read[key] === undefined) ||
    levels.some((level) => oneOf(ACTIVITIES, level) === null) ||
    // A link made with another list: its labels mean nothing here.
    related.some((id) => !relations.some((known) => known.id === id))
  return { filters, unused }
}

/** The advanced filters as the address's own keys: only what is set. A code goes as a number, which the router writes without quotes. */
function finderSearchOf(filters: FinderFilters): Partial<Record<(typeof FINDER_KEYS)[number], string | number>> {
  return {
    ...(filters.cui ? { cui: Number(filters.cui) } : {}),
    ...(filters.neighbours ? { neighbours: 'yes' } : {}),
    ...(filters.locality ? { locality: filters.locality } : {}),
    ...(filters.income ? { income: filters.income } : {}),
    ...(filters.trend ? { trend: filters.trend } : {}),
    ...(filters.activity.length > 0 ? { activity: filters.activity.join(',') } : {}),
    ...(filters.hideGroups ? { groups: 'hidden' } : {}),
    ...(filters.relation.length > 0 ? { relation: filters.relation.map(({ id }) => id).join(',') } : {}),
  }
}

/** An address with its advanced filters as the page read them; the rest of it as it was. */
export function withFilters(previous: Record<string, unknown>, filters: FinderFilters): Record<string, unknown> {
  return { ...withoutFinderKeys(previous), ...finderSearchOf(filters) }
}

/** The address of a finder question: the site's own keys kept, the question's and the filters' replaced. */
export function finderAddress(previous: Record<string, unknown>, query: FinderQuery): Record<string, unknown> {
  return { ...withFilters(siteKeys(previous), query), ...searchOf(query) }
}

/**
 * A question the page's plain controls made (the statuses, a ready question,
 * „Șterge tot"), as the finder's: they spread the question they were given,
 * so the advanced filters come through, and one built from nothing clears
 * them. Neighbours go with their county.
 */
export function asFinderQuery(next: RegistryQuery | FinderQuery): FinderQuery {
  const query = { ...EMPTY_FINDER, ...next }
  return query.county === null ? { ...query, neighbours: false } : query
}

/** A selection's identity, for its read and its table page. */
export function finderKey(query: FinderQuery): string {
  return JSON.stringify({ ...searchOf(query), ...finderSearchOf(query) })
}

/** The question as the API's `NgoFinderFilter`. */
export function finderFilterOf(query: FinderQuery, counties: NgoRegistrySummary['counties']): Record<string, unknown> {
  const countyCode = counties.find((county) => county.source === query.county)?.code
  return {
    ...(query.q ? { name: { contains: query.q } } : {}),
    ...(query.registryNumber ? { registryNumber: { eq: query.registryNumber } } : {}),
    ...(query.cui ? { cui: { eq: query.cui } } : {}),
    ...(countyCode ? { countyCode: { eq: countyCode } } : {}),
    ...(query.locality ? { locality: { contains: query.locality } } : {}),
    ...(query.category ? { category: { eq: query.category } } : {}),
    ...(query.status ? { status: { eq: REGISTRY_STATUS_VALUE[query.status] } } : {}),
    ...(query.publicUtility === null ? {} : { publicUtility: { eq: query.publicUtility } }),
    ...(query.income ? { income: INCOME_BOUNDS[query.income] } : {}),
    ...(query.trend ? { incomeTrend: { eq: query.trend } } : {}),
    ...(query.activity.length > 0 ? { activity: { in: query.activity } } : {}),
    ...(query.relation.length > 0 ? { relation: { in: query.relation.map(({ word }) => word) } } : {}),
  }
}
