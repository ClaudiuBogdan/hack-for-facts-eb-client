import { EU, getPoint, getYears, latestCommonYear, type Observation, type Series } from '@/features/eurostat/model'
import { HOME, caveatsOf, segmentsOf, type Caveats } from './math'

/** The box the lines are drawn in; the sparkline stretches it to its own size. */
export const SPARK = { width: 100, height: 28 } as const
const INSET = 3

export interface Preview {
  /** Most recent shared year in the series, independent of the page selection. */
  readonly year: number
  readonly home: Observation
  readonly peer: Observation
  /** The day the series was retrieved from Eurostat. */
  readonly retrieved: string
  /** For the series and this preview's own peer. */
  readonly caveats: Caveats
  /** SVG paths, one for each unbroken run of years. */
  readonly homeLines: readonly string[]
  readonly peerLines: readonly string[]
  /** Romania's point in `year`, as a path without length: its round cap draws the dot. */
  readonly marker: string | null
  /** The height of zero, when the values lie on both sides of it. */
  readonly zero: number | null
}

/** Kept by series, never by indicator: two releases of one indicator have their own previews. */
const previews = new WeakMap<Series, Map<string, Preview | null>>()

function buildPreview(series: Series, peer: string): Preview | null {
  const years = getYears(series)
  const homePoints = years.map((year) => getPoint(series, HOME, year))
  const peerPoints = years.map((year) => getPoint(series, peer, year))
  const values = [...homePoints, ...peerPoints].flatMap((point) => (point.value === null ? [] : [point.value]))
  if (values.length === 0) return null

  const first = years[0]
  const span = years[years.length - 1] - first
  const low = Math.min(...values)
  const range = Math.max(...values) - low
  const x = (year: number) =>
    span === 0 ? SPARK.width / 2 : INSET + ((year - first) / span) * (SPARK.width - 2 * INSET)
  const y = (value: number) =>
    range === 0 ? SPARK.height / 2 : SPARK.height - INSET - ((value - low) / range) * (SPARK.height - 2 * INSET)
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

/** At most 27 peers for a series, which never changes once read. */
export function previewOf(series: Series, peer: string = EU): Preview | null {
  const byPeer = previews.get(series) ?? new Map<string, Preview | null>()
  previews.set(series, byPeer)
  const known = byPeer.get(peer)
  if (known !== undefined) return known
  const preview = buildPreview(series, peer)
  byPeer.set(peer, preview)
  return preview
}
