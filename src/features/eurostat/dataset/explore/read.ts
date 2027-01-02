import { isRegional, TOURISM_COUNTRIES } from './regions'
import { EU, MEMBERS } from '@/features/eurostat/model'
import {
  SeriesUnavailable,
  members,
  readPage,
  seriesPage,
  type Filters,
  type Loaded,
  type Point,
  type Row,
} from '../series'
import { isWithin, type YearRange } from './periods'

/** Every query about the values of one version of a dataset starts with this. */
export const keyOf = ({ publication, snapshot, code }: Loaded) =>
  ['eurostat', 'values', publication, snapshot ?? null, code] as const

export const GEO = 'geo'
const HOME = 'RO'

/** Candidates for an opening or a nearby series. The API returns fewer when they are long. */
const CANDIDATES = 20
const PAGE = 100
/** Read one bounded batch at a time. Regional tourism takes four full-size pages. */
const PLACE_PAGES = 2
const REGION_PAGES = 8

/**
 * Sends the optional parameters and, when they are refused, asks once more without them. An older API does not take a
 * period range or filters on members, and a newer one refuses a range without periods or a code it does not have.
 */
async function withOptional<T>(
  optional: Filters,
  read: (extra: Filters) => Promise<T>
): Promise<{ readonly answer: T; readonly applied: boolean }> {
  if (Object.keys(optional).length === 0) return { answer: await read({}), applied: true }
  try {
    return { answer: await read(optional), applied: true }
  } catch (error) {
    if (!(error instanceof SeriesUnavailable)) throw error
  }
  return { answer: await read({}), applied: false }
}

/** The parameters that have a value: an absent one is not sent. */
const sent = (params: Readonly<Record<string, string | number | undefined>>): Filters =>
  Object.fromEntries(
    Object.entries(params).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]]))
  )

interface RowsRequest {
  readonly filters: Filters
  readonly limit: number
  readonly after?: number
  readonly range?: YearRange
  readonly period?: string
}

async function readRows(dataset: Loaded, request: RowsRequest, signal: AbortSignal) {
  const { filters, limit, after = 0, range = {}, period } = request
  const bounds = sent({ fromPeriod: range.from, toPeriod: range.to })
  const params = sent({ filters: JSON.stringify(filters), after, limit, period })
  const { answer } = await withOptional(bounds, async (extra) =>
    seriesPage.parse(await readPage(dataset, 'series', { ...params, ...extra }, signal))
  )
  const pinned = Object.entries(filters)
  for (const { dimensions } of answer.items) {
    if (
      dataset.axes.some(({ axis }) => dimensions[axis] === undefined) ||
      pinned.some(([axis, code]) => dimensions[axis] !== code)
    ) {
      throw new Error('Unexpected Eurostat series')
    }
  }
  return {
    next: answer.next,
    // The same bounds again: an API that does not know them answers with every period.
    rows: answer.items.map((row): Row => ({
      ...row,
      observations: row.observations.filter((point) => isWithin(range, point.period)),
    })),
  }
}

/** Codes that name a published total. Nothing is added up here. */
const TOTALS = new Set(['TOTAL', 'T'])

const latestValue = ({ observations }: Row): string =>
  observations.reduce((latest, { period, value }) => (value !== null && period > latest ? period : latest), '')

const totalsIn = (row: Row): number => Object.values(row.dimensions).filter((code) => TOTALS.has(code)).length

/** A published series with values: one of published totals first, then the most recent, then the source's own order. */
function pickOpening(rows: readonly Row[]): Row | null {
  const [best] = rows
    .filter((row) => latestValue(row) !== '')
    .sort((a, b) => totalsIn(b) - totalsIn(a) || latestValue(b).slice(0, 4).localeCompare(latestValue(a).slice(0, 4)))
  return best ?? null
}

/** No such series, rather than a failure: a code that this dataset does not have is one answer to a guess of ours. */
async function guess(read: Promise<{ readonly rows: readonly Row[] }>): Promise<readonly Row[]> {
  try {
    return (await read).rows
  } catch (error) {
    if (error instanceof SeriesUnavailable) return []
    throw error
  }
}

/**
 * One series exactly as published. With every dimension pinned it is that series or none. Otherwise a real one is
 * chosen among those that match, for Romania where the dataset has it. A selection is never put together from codes
 * that may not occur together.
 */
export async function resolveSeries(
  dataset: Loaded,
  pins: Filters,
  range: YearRange,
  signal: AbortSignal
): Promise<Row | null> {
  if (dataset.axes.every(({ axis }) => pins[axis] !== undefined)) {
    return (await readRows(dataset, { filters: pins, limit: 1, range }, signal)).rows[0] ?? null
  }
  const isPlaceOpen = pins[GEO] === undefined && dataset.axes.some(({ axis }) => axis === GEO)
  // The catalogue flags a national RO series. NUTS tables can instead have eight Romanian regions.
  // Ask for an actual published combination, and respect explicit geography and residence pins.
  if (isPlaceOpen && isRegional(dataset)) {
    const home = pickOpening(
      await guess(readRows(dataset, { filters: { ...pins, geo: 'RO11' }, limit: CANDIDATES, range }, signal))
    )
    if (home) return home
  }
  if (isPlaceOpen && dataset.code === TOURISM_COUNTRIES) {
    const filters = { geo: HOME, unit: 'NR', nace_r2: 'I551-I553', c_resid: 'TOTAL', ...pins }
    const home = pickOpening(await guess(readRows(dataset, { filters, limit: 1, range }, signal)))
    if (home) return home
  }
  if (isPlaceOpen && dataset.metadata.hasRomania !== false) {
    const filters = { ...pins, [GEO]: HOME }
    const home = pickOpening(await guess(readRows(dataset, { filters, limit: CANDIDATES, range }, signal)))
    if (home) return home
  }
  const { rows } = await readRows(dataset, { filters: pins, limit: CANDIDATES, range }, signal)
  return pickOpening(rows) ?? rows[0] ?? null
}

/** The published series that shares most codes with one that does not exist, keeping the code just chosen. */
export async function closestSeries(
  dataset: Loaded,
  wanted: Filters,
  kept: string | null,
  signal: AbortSignal
): Promise<Row | null> {
  const shared = ({ dimensions }: Row) =>
    Object.entries(wanted).filter(([axis, code]) => dimensions[axis] === code).length
  const anchor: Filters = kept !== null && wanted[kept] !== undefined ? { [kept]: wanted[kept] } : {}
  const sameHome = wanted[GEO] === undefined ? anchor : { ...anchor, [GEO]: wanted[GEO] }
  for (const filters of [sameHome, anchor]) {
    const rows = await guess(readRows(dataset, { filters, limit: PAGE }, signal))
    const [best] = [...rows].sort(
      (a, b) => shared(b) - shared(a) || Number(latestValue(b) !== '') - Number(latestValue(a) !== '')
    )
    if (best) return best
  }
  return null
}

/**
 * A page of an axis. With `others`, only the codes that have a series with them, when the API can tell: `isNarrowed`
 * says whether it did.
 */
export async function readCodes(dataset: Loaded, axis: string, others: Filters, after: number, signal: AbortSignal) {
  const optional = sent({ filters: Object.keys(others).length > 0 ? JSON.stringify(others) : undefined })
  const params = sent({ axis, after, limit: PAGE })
  const { answer, applied } = await withOptional(optional, async (extra) =>
    members.parse(await readPage(dataset, 'members', { ...params, ...extra }, signal))
  )
  if (answer.axis !== axis) throw new Error('Unexpected Eurostat axis')
  return {
    codes: answer.items.map(({ code }) => code),
    next: answer.next,
    isNarrowed: applied && optional.filters !== undefined,
  }
}

export interface Place {
  readonly geo: string
  /** Undefined when the series has no cell for the period. */
  readonly point: Point | undefined
}

/** The same series in other places, for one period. `filters` has every dimension but the place. */
export async function readPlaces(
  dataset: Loaded,
  filters: Filters,
  period: string,
  after: number,
  signal: AbortSignal
): Promise<{ readonly places: readonly Place[]; readonly next: number | null }> {
  const places: Place[] = []
  let next: number | null = after
  // Lists can page through the results. Maps wait for the final batch before counting any places.
  const pageLimit = isRegional(dataset) ? REGION_PAGES : PLACE_PAGES
  for (let page = 0; page < pageLimit && next !== null; page += 1) {
    const answer = await readRows(dataset, { filters, limit: PAGE, after: next, period }, signal)
    places.push(
      ...answer.rows.map(({ dimensions, observations }) => ({
        geo: dimensions[GEO],
        point: observations.find((point) => point.period === period),
      }))
    )
    if (answer.next !== null && answer.next <= next) throw new Error('Eurostat pagination did not advance')
    next = answer.next
  }
  return { places, next }
}

/**
 * Every series that matches, whole, or null: when the API refuses the selection, or when `maxPages` do not hold it all.
 * Part of the places would give wrong ranks. Long series make short pages, so only `next` says where the list ends.
 */
export async function readAllRows(
  dataset: Loaded,
  filters: Filters,
  range: YearRange,
  maxPages: number,
  signal: AbortSignal
): Promise<readonly Row[] | null> {
  const rows: Row[] = []
  let after = 0
  try {
    for (let page = 0; page < maxPages; page += 1) {
      const answer = await readRows(dataset, { filters, limit: PAGE, after, range }, signal)
      rows.push(...answer.rows)
      if (answer.next === null) return rows
      after = answer.next
    }
  } catch (error) {
    if (!(error instanceof SeriesUnavailable)) throw error
  }
  return null
}

/** Code parts such as NAC and MNAC: amounts in each country's own currency. */
const NATIONAL_CURRENCY = /(?:^|_)[BKMT]?NAC(?:_|$)/u
/** Code parts such as I15, I2015 and PD20: an index of the country's own base year. */
const BASE_YEAR_INDEX = /(?:^|_)(?:I|PD)(?:\d{2}|\d{4})(?:_|$)/u
/** An index without its base in the code, purchasing power parities and exchange rates: each country has its own scale. */
const OWN_SCALE = /(?:^|_)INX(?:_|$)|^(?:PPP|EXR)(?:_|$)/u

/** Growth rates are comparable even when the underlying amounts use national currencies. */
export const CHANGE_RATE = /(?:^|_)(?:PCH|RCH)(?:_|$)/u

/** Whether the values of two places say anything side by side. */
export const isComparable = (selection: Filters): boolean =>
  !Object.entries(selection).some(
    ([axis, code]) =>
      axis !== GEO &&
      (OWN_SCALE.test(code) || (NATIONAL_CURRENCY.test(code) && !(axis === 'unit' && CHANGE_RATE.test(code))))
  ) && !BASE_YEAR_INDEX.test(selection.unit ?? '')

/** Groups of countries. They can contain the places listed beside them. */
export const isAggregate = (geo: string): boolean => /^(?:EU|EA|EEA|EFTA)(?:\d|_|$)/u.test(geo)

/** One country, in the Union or not. Regions, parts of countries and groups have other codes. */
export const isCountry = (geo: string): boolean => /^[A-Z]{2}$/u.test(geo) && !isAggregate(geo)

/** What a country can be compared with: another country, or the Union as it is now. */
export const isPeer = (geo: string): boolean => geo === EU || isCountry(geo)

/** More places than this are regions, which the map of states cannot show. */
const NATIONAL_PLACES = 150

/** The map draws the member states, so the dataset must be a national one. */
export const isNational = (dataset: Loaded): boolean => {
  const places = dataset.axes.find(({ axis }) => axis === GEO)
  return places !== undefined && places.count > 1 && places.count <= NATIONAL_PLACES
}

export const isMember = (geo: string | undefined): geo is string => geo !== undefined && MEMBERS.includes(geo)
