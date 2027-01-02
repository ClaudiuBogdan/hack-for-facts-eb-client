import { plottable } from '@/features/eurostat/dataset/explore/periods'
import { GEO } from '@/features/eurostat/dataset/explore/read'
import type { Loaded, Row } from '@/features/eurostat/dataset/series'
import { EU, MEMBERS, type Comparable, type Observation } from '@/features/eurostat/model'
import { HOME } from '../chart/math'

/** One series of a dataset in every place that can be compared, in the shape the comparison views read. */
export interface Compared {
  readonly series: Comparable & { readonly home: string }
  /** The source's spelling of each `year`. */
  readonly periods: ReadonlyMap<number, string>
  readonly isAnnual: boolean
  /** The peer until the reader chooses one. */
  readonly defaultPeer: string
  /** Enough member states have values for a ranking and a map. */
  readonly hasStates: boolean
}

const DAY = 86_400_000
const PER_YEAR: Readonly<Record<string, number>> = { S: 2, T: 3, Q: 4 }

/** Weeks and days count from a Monday: 1 January 1970 was a Thursday. */
const daysFromMonday = (day: number): number => Math.round(day / DAY) + 3

/**
 * The place of a period in time: consecutive periods of one frequency are one apart, and a year is itself. NaN for a
 * spelling we do not know. Business days skip the weekend, so a Monday follows a Friday.
 */
function placeInTime(period: string, isBusinessDays: boolean): number {
  const year = Number(period.slice(0, 4))
  if (period.length === 4) return year
  const letter = period.charAt(5)
  const part = Number(period.slice(6))
  if (letter === 'W') return Math.floor(daysFromMonday(Date.UTC(year, 0, 4)) / 7) + part
  if (PER_YEAR[letter] !== undefined) return year * PER_YEAR[letter] + part
  if (/^\d{4}-\d{2}$/u.test(period)) return year * 12 + Number(period.slice(5))
  const day = daysFromMonday(Date.parse(period))
  const week = Math.floor(day / 7)
  return isBusinessDays ? week * 5 + Math.min(day - week * 7, 4) : day
}

/** A difference of two values has no more decimals than they do, and never more than a number can hold. */
const MOST_DECIMALS = 12

function decimalsOf(text: string): number {
  const [mantissa, exponent = '0'] = text.toLowerCase().split('e')
  const fraction = mantissa.split('.')[1] ?? ''
  return Math.min(MOST_DECIMALS, Math.max(0, fraction.length - Number(exponent)))
}

/** Where the Union cannot be compared, a country the reader knows stands in for it. */
const PEERS: readonly string[] = [EU, HOME, 'BG', ...MEMBERS]

/**
 * The series shown beside the same series in other places. Null when there is nothing to compare. The periods are those
 * of the series shown: they are the ones the page can select.
 */
export function compare(dataset: Loaded, row: Row, rows: readonly Row[] | null | undefined): Compared | null {
  const home = row.dimensions[GEO]
  const points = plottable(row.observations)
  if (!rows || home === undefined || !points.some(({ value }) => value !== null)) return null

  const isBusinessDays = row.dimensions.freq === 'B'
  const places = new Map(points.map(({ period }) => [period, placeInTime(period, isBusinessDays)]))
  if (![...places.values()].every(Number.isFinite)) return null

  // Rows read for another selection would put two measures on one scale.
  const isSameSeries = ({ dimensions }: Row) =>
    dataset.axes.every(({ axis }) => axis === GEO || dimensions[axis] === row.dimensions[axis])
  const others = rows.filter((other) => other.dimensions[GEO] !== home && isSameSeries(other))
  const cells = [row, ...others].flatMap(({ dimensions, observations }) =>
    observations.flatMap(({ period, value, flag }) => {
      const year = places.get(period)
      return year === undefined ? [] : [{ geo: dimensions[GEO], year, value, flag }]
    })
  )
  const observations = cells.map(({ value, ...cell }): Observation => ({
    ...cell,
    value: value === null ? null : Number(value),
  }))

  const reporting = new Set(observations.flatMap(({ geo, value }) => (value === null ? [] : [geo])))
  const defaultPeer = [...PEERS, ...reporting].find((geo) => geo !== home && reporting.has(geo))
  if (defaultPeer === undefined) return null
  return {
    series: {
      home,
      observations,
      digits: cells.reduce((most, { value }) => (value === null ? most : Math.max(most, decimalsOf(value))), 0),
    },
    periods: new Map([...places].map(([period, year]) => [year, period])),
    isAnnual: points[0].period.length === 4,
    defaultPeer,
    hasStates: MEMBERS.filter((geo) => reporting.has(geo)).length > 1,
  }
}
