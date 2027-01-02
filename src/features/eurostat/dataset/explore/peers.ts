import { skipToken, useQuery } from '@tanstack/react-query'
import type { Filters, Loaded, Row } from '../series'
import { isDated, plottable, yearOf, type YearRange } from './periods'
import { GEO, isComparable, isMember, isNational, isPeer, keyOf, readAllRows } from './read'
import { isRegional } from './regions'

/**
 * The most one comparison may read. Four decades of months for 40 countries fit; years of daily values do not, and are
 * not asked for. The API ends a page at 240 KB, which is some 3,500 cells, so the pages have room for all of them.
 */
const MAX_CELLS = 24_000
const MAX_PAGES = 8

/** The fewest member states with a value in the same period that make a comparison. */
const MIN_MEMBERS = 2

interface Peers {
  /** As published, in the source's order. */
  readonly rows: readonly Row[]
  /** The periods in which enough member states have a value. */
  readonly shared: readonly string[]
}

/** The part of the years between `first` and `last` that the range keeps. */
function shareOf({ from, to }: YearRange, first: string, last: string): number {
  if (!isDated(first) || !isDated(last)) return 1
  const [start, end] = [yearOf(first), yearOf(last)]
  const kept = Math.min(to ?? end, end) - Math.max(from ?? start, start) + 1
  return Math.max(0, kept) / (end - start + 1)
}

/** An upper estimate, from the description of the dataset: most places have fewer periods. */
function expectedCells(dataset: Loaded, freq: string | undefined, range: YearRange): number {
  const places = dataset.axes.find(({ axis }) => axis === GEO)?.count ?? 0
  const sameFrequency = dataset.periods.filter(({ frequency }) => frequency === freq)
  return (sameFrequency.length > 0 ? sameFrequency : dataset.periods).reduce(
    (total, { count, first, last }) => total + places * count * shareOf(range, first, last),
    0
  )
}

/** Whether the other countries are worth asking for. Everything here is known without a request. */
function canRead(dataset: Loaded, { dimensions, observations }: Row, range: YearRange): boolean {
  return (
    isNational(dataset) &&
    !isRegional(dataset) &&
    isPeer(dimensions[GEO]) &&
    isComparable(dimensions) &&
    plottable(observations).some(({ value }) => value !== null) &&
    expectedCells(dataset, dimensions.freq, range) <= MAX_CELLS
  )
}

/** The periods in which at least `MIN_MEMBERS` member states have a value. Zero is a value. */
function sharedPeriods(rows: readonly Row[]): readonly string[] {
  const members = new Map<string, Set<string>>()
  for (const { dimensions, observations } of rows) {
    const geo = dimensions[GEO]
    if (!isMember(geo)) continue
    for (const { period, value } of observations) {
      if (value === null || !isDated(period)) continue
      members.set(period, (members.get(period) ?? new Set<string>()).add(geo))
    }
  }
  return [...members].flatMap(([period, geos]) => (geos.size >= MIN_MEMBERS ? [period] : []))
}

/** Nothing here depends on the country shown, so one answer serves all of them. */
async function readPeers(
  dataset: Loaded,
  others: Filters,
  range: YearRange,
  signal: AbortSignal
): Promise<Peers | null> {
  const all = await readAllRows(dataset, others, range, MAX_PAGES, signal)
  if (all === null) return null
  const rows = all.filter(({ dimensions }) => isPeer(dimensions[GEO]))
  if (new Set(rows.map(({ dimensions }) => dimensions[GEO])).size < rows.length) {
    throw new Error('Duplicate Eurostat geography')
  }
  const shared = sharedPeriods(rows)
  return shared.length > 0 ? { rows, shared } : null
}

/** The comparison as seen from one place; null when that place has no value in a shared period. */
function peersOf({ rows, shared }: Peers, geo: string): readonly Row[] | null {
  const own = rows.find(({ dimensions }) => dimensions[GEO] === geo)
  return own?.observations.some(({ period, value }) => value !== null && shared.includes(period)) ? rows : null
}

/**
 * The series shown, in every country that has it and in the Union as published, which is never a member to rank. `data`
 * is null when there is no comparison, and undefined while it loads or after it failed. The series never waits for it.
 */
export function usePeers(dataset: Loaded, row: Row | null, range: YearRange) {
  const others =
    row !== null && canRead(dataset, row, range)
      ? Object.fromEntries(Object.entries(row.dimensions).filter(([axis]) => axis !== GEO))
      : null
  return useQuery({
    // Without a comparison the key is another one, and never has data: rows read for another country cannot answer.
    queryKey: [...keyOf(dataset), 'peers', others, range.from ?? null, range.to ?? null],
    queryFn: others === null ? skipToken : ({ signal }) => readPeers(dataset, others, range, signal),
    placeholderData: others === null ? null : undefined,
    select: (peers) => (peers === null || row === null ? null : peersOf(peers, row.dimensions[GEO])),
    staleTime: Infinity,
    retry: 1,
  })
}
