import { t } from '@lingui/core/macro'
import {
  EU,
  MEMBERS,
  getPoint,
  getYears,
  type MetricId,
  type Observation,
  type Series,
} from '@/features/eurostat/model'

export const HOME = 'RO'

export const percent = (fraction: number) => `${(fraction * 100).toFixed(3)}%`

/** Eurostat flags can be combined („bp"), so a break is a letter in the flag, not the whole flag. */
export const isBreak = (point: Observation) => point.flag.includes('b')

/** A published value that Eurostat marks as following a different definition. */
export const hasOtherDefinition = (point: Observation) => point.value !== null && point.flag.includes('d')

/**
 * The runs of years a line may join: consecutive years that both have a value. A missing year ends the run, and a
 * year flagged as a break in the series opens a new one.
 */
export function segmentsOf(points: readonly Observation[]): readonly (readonly Observation[])[] {
  const segments: Observation[][] = []
  let run: Observation[] = []
  for (const point of points) {
    const previous = run[run.length - 1]
    if (previous && (point.value === null || point.year !== previous.year + 1 || isBreak(point))) {
      segments.push(run)
      run = []
    }
    if (point.value !== null) run.push(point)
  }
  if (run.length > 0) segments.push(run)
  return segments
}

/** Romania minus the peer, or null when either has no value: a missing value is never a zero. */
export function differenceOf(series: Series, peer: string, year: number): number | null {
  const home = getPoint(series, HOME, year).value
  const other = getPoint(series, peer, year).value
  return home === null || other === null ? null : Number((home - other).toFixed(6))
}

/** The years in which one country's values carry a flag. */
export type FlaggedYears = { readonly geo: string; readonly years: readonly number[] }

export type Caveats = {
  /** Breaks that separate two paired years: one in the first paired year has nothing before it to compare with. */
  readonly breaks: readonly FlaggedYears[]
  /** Values with a different definition. This says nothing about a change in time, so it is not a break. */
  readonly definitions: readonly FlaggedYears[]
}

/** What limits a comparison over the years in which Romania and the peer both have a value. */
export function caveatsOf(series: Series, peer: string): Caveats {
  const periods = getYears(series)
  const paired = periods.filter((year) => differenceOf(series, peer, year) !== null)
  if (paired.length === 0) return { breaks: [], definitions: [] }
  const first = paired[0]
  const last = paired[paired.length - 1]
  const flagged = (matches: (point: Observation) => boolean) =>
    [HOME, peer].flatMap((geo): FlaggedYears[] => {
      const years = periods.filter((year) => {
        const point = getPoint(series, geo, year)
        return point.value !== null && year >= first && year <= last && matches(point)
      })
      return years.length > 0 ? [{ geo, years }] : []
    })
  return {
    breaks: flagged((point) => isBreak(point) && point.year > first),
    definitions: flagged((point) => hasOtherDefinition(point) && paired.includes(point.year)),
  }
}

const NUMBER = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 })

/** The signed number alone; its unit is `differenceUnit`, because a gap between percentages is not a percentage. */
export function signedNumber(value: number): string {
  const text = NUMBER.format(Math.abs(value))
  // The sign follows the printed figure, so a rounded-away gap never reads „+0".
  if (!/[1-9]/.test(text)) return text
  return `${value > 0 ? '+' : '−'}${text}`
}

/** Short enough for the margin of the plot. PPS is an index here, so its gaps are index points and never „PPS". */
export const differenceUnitShort = (id: MetricId) => (id === 'PPS' ? t`pct. indice` : t`pp`)

type RankRow = {
  readonly geo: string
  readonly point: Observation
  readonly rank: number
  readonly tied: boolean
}

type Ranking = {
  readonly ranked: readonly RankRow[]
  /** The members with no value in the year: they have no rank. */
  readonly missing: readonly Pick<RankRow, 'geo' | 'point'>[]
  readonly union: Observation
  /** The members that have a value in the year: the denominator of every rank. */
  readonly total: number
}

/** The member states in descending order of value; equal values share a rank and the next one skips (1, 2, 2, 4). */
export function rankingOf(series: Series, year: number): Ranking {
  const points = MEMBERS.map((geo) => getPoint(series, geo, year))
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]))
  const ranked = points.flatMap((point): RankRow[] => {
    const { geo, value } = point
    if (value === null) return []
    return [
      {
        geo,
        point,
        rank: values.filter((other) => other > value).length + 1,
        tied: values.filter((other) => other === value).length > 1,
      },
    ]
  })
  return {
    ranked: ranked.sort((a, b) => a.rank - b.rank || a.geo.localeCompare(b.geo)),
    missing: points.filter((point) => point.value === null).map((point) => ({ geo: point.geo, point })),
    union: getPoint(series, EU, year),
    total: values.length,
  }
}

/** The short ranking of a small screen: the first three, Romania with its neighbours, the peer and the last. */
export function shortListOf(ranked: readonly RankRow[], peer: string): ReadonlySet<string> {
  const home = ranked.findIndex((row) => row.geo === HOME)
  const kept = ranked.filter(
    (_, index) => index < 3 || index === ranked.length - 1 || (home !== -1 && Math.abs(index - home) <= 1)
  )
  return new Set([...kept.map((row) => row.geo), HOME, peer])
}
