export type MetricId = 'B9' | 'GD' | 'TE' | 'TR' | 'GF09' | 'GF07' | 'GF10' | 'GF02' | 'AROPE' | 'UNE' | 'PPS'

export type Observation = {
  readonly geo: string
  readonly year: number
  /** `null` means Eurostat published no value. Zero is a real value. */
  readonly value: number | null
  /** Eurostat status codes, possibly combined (`b`, `p`, `bp`); empty when unflagged. */
  readonly flag: string
}

export type Series = {
  readonly id: MetricId
  /** Lowercase dataset code, e.g. `gov_10dd_edpt1`. */
  readonly code: string
  /** ISO 8601 time of Eurostat's last data update. */
  readonly updated: string
  /** ISO 8601 date (`YYYY-MM-DD`, UTC) when the response was retrieved. */
  readonly retrieved: string
  /** The API request these observations came from. It answers with current data, so a later revision can differ. */
  readonly url: string
  readonly observations: readonly Observation[]
}

/** Eurostat codes: Greece is `EL`, not `GR`. */
export const MEMBERS: readonly string[] = [
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'EL',
  'ES',
  'FI',
  'FR',
  'HR',
  'HU',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
]

export const EU = 'EU27_2020'

const HOME = 'RO'

/**
 * What a comparison reads, from the gallery or from any dataset. Where the periods are not years, `year` is the place of
 * the period in time, one apart for consecutive ones.
 */
export type Comparable = Pick<Series, 'observations'> & {
  /** The place compared with the others: Romania unless named. */
  readonly home?: string
  /** The most decimals the source writes, when they are known. A difference keeps no more. */
  readonly digits?: number
}

export const homeOf = ({ home }: Comparable): string => home ?? HOME

interface Lookup {
  readonly points: ReadonlyMap<string, Observation>
  readonly years: readonly number[]
  readonly places: ReadonlySet<string>
}

/** Observations never change once read, and a monthly series has thousands of them. */
const lookups = new WeakMap<readonly Observation[], Lookup>()

const keyOf = (geo: string, year: number) => `${geo} ${year}`

function lookupOf({ observations }: Comparable): Lookup {
  const known = lookups.get(observations)
  if (known) return known
  const points = new Map<string, Observation>()
  for (const point of observations) {
    const key = keyOf(point.geo, point.year)
    if (!points.has(key)) points.set(key, point)
  }
  const lookup = {
    points,
    years: [...new Set(observations.map(({ year }) => year))].sort((a, b) => a - b),
    places: new Set(observations.map(({ geo }) => geo)),
  }
  lookups.set(observations, lookup)
  return lookup
}

export const getPoint = (series: Comparable, geo: string, year: number): Observation =>
  lookupOf(series).points.get(keyOf(geo, year)) ?? { geo, year, value: null, flag: '' }

export const getYears = (series: Comparable): readonly number[] => lookupOf(series).years

/** The places that have a series, even one without any value. */
export const getPlaces = (series: Comparable): ReadonlySet<string> => lookupOf(series).places

/** Latest year with a value for both the home place and `peer`, else the latest year in the series. */
export function latestCommonYear(series: Comparable, peer: string): number {
  const years = getYears(series)
  const pair = [homeOf(series), peer]
  const common = years.filter((year) => pair.every((geo) => getPoint(series, geo, year).value !== null))
  return Math.max(...(common.length > 0 ? common : years))
}
