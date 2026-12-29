import {
  EU,
  getPoint,
  getYears,
  latestCommonYear,
  type MetricId,
  type Observation,
} from '@/features/eurostat/model'
import { HOME, caveatsOf, segmentsOf, type Caveats } from './math'
import { savedSeries } from '../data'

/** The box the lines are drawn in; the sparkline stretches it to its own size. */
export const SPARK = { width: 100, height: 28 } as const
const INSET = 3

export interface Preview {
  /** Most recent shared year in the saved series, independent of the page selection. */
  readonly year: number
  readonly home: Observation
  readonly peer: Observation
  /** The day the saved copy was taken. */
  readonly retrieved: string
  /** For the saved series and this preview's own peer. */
  readonly caveats: Caveats
  /** SVG paths, one for each unbroken run of years. */
  readonly homeLines: readonly string[]
  readonly peerLines: readonly string[]
  /** Romania's point in `year`, as a path without length: its round cap draws the dot. */
  readonly marker: string | null
  /** The height of zero, when the values lie on both sides of it. */
  readonly zero: number | null
}

const previews = new Map<string, Preview | null>()

function buildPreview(id: MetricId, peer: string): Preview | null {
  const series = savedSeries(id)
  const years = getYears(series)
  const homePoints = years.map((year) => getPoint(series, HOME, year))
  const peerPoints = years.map((year) => getPoint(series, peer, year))
  const values = [...homePoints, ...peerPoints].flatMap((point) =>
    point.value === null ? [] : [point.value]
  )
  if (values.length === 0) return null

  const first = years[0]
  const span = years[years.length - 1] - first
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  const x = (year: number) =>
    span === 0 ? SPARK.width / 2 : INSET + ((year - first) / span) * (SPARK.width - 2 * INSET)
  const y = (value: number) =>
    range === 0
      ? SPARK.height / 2
      : SPARK.height - INSET - ((value - low) / range) * (SPARK.height - 2 * INSET)
  const at = (year: number, value: number) => `${x(year).toFixed(2)} ${y(value).toFixed(2)}`

  /** A lone year becomes a line onto itself, so it still shows as a dot. */
  const lines = (points: readonly Observation[]) =>
    segmentsOf(points).map((run) => {
      const spots = run.flatMap(({ year, value }) => (value === null ? [] : [at(year, value)]))
      return `M${(spots.length === 1 ? [spots[0], spots[0]] : spots).join('L')}`
    })

  const year = latestCommonYear(series, peer)
  const home = getPoint(series, HOME, year)
  const spot = home.value === null ? null : at(year, home.value)
  return {
    year,
    home,
    peer: getPoint(series, peer, year),
    retrieved: series.retrieved,
    caveats: caveatsOf(series, peer),
    homeLines: lines(homePoints),
    peerLines: lines(peerPoints),
    marker: spot === null ? null : `M${spot}L${spot}`,
    zero: low < 0 && low + range > 0 ? y(0) : null,
  }
}

/** At most 11 indicators × 27 peers from the immutable, local snapshot. */
export function previewOf(id: MetricId, peer: string = EU): Preview | null {
  const key = `${id}/${peer}`
  const known = previews.get(key)
  if (known !== undefined) return known
  let preview: Preview | null = null
  try {
    preview = buildPreview(id, peer)
  } catch {
    // The indicator can still be opened, and its page reports what is wrong with the data.
  }
  previews.set(key, preview)
  return preview
}
