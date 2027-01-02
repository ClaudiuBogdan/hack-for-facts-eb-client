import { getPoint, getYears, type Observation, type Series } from '@/features/eurostat/model'
import { HOME } from './math'
import { previewOf, type Preview } from './preview'

/** The part of the page's selection that another indicator keeps when it opens. */
export interface Destination {
  readonly peer: string
  /** The year the reader chose. Without one, each indicator opens in its latest common year. */
  readonly year?: number
}

export interface Opening {
  readonly preview: Preview
  readonly year: number
  readonly home: Observation
  readonly peer: Observation
  /** The year asked for, when the series does not reach it. */
  readonly outsideYear?: number
  /** Where both values exist, when `year` lacks one of them. */
  readonly commonYear?: number
}

/** What the page will show for an indicator, by the same rule as `useExplorer`, from its series in the release on screen. */
export function openingOf(series: Series, peer: string, asked?: number): Opening | null {
  const preview = previewOf(series, peer)
  if (!preview) return null
  const latest = {
    preview,
    year: preview.year,
    home: preview.home,
    peer: preview.peer,
  }
  if (asked === undefined || asked === preview.year) return latest

  if (!getYears(series).includes(asked)) return { ...latest, outsideYear: asked }

  const home = getPoint(series, HOME, asked)
  const other = getPoint(series, peer, asked)
  const hasGap = home.value === null || other.value === null
  const hasCommonYear = preview.home.value !== null && preview.peer.value !== null
  return {
    // The dot stands at the latest common year, which is not the year printed here.
    preview: { ...preview, marker: null },
    year: asked,
    home,
    peer: other,
    commonYear: hasGap && hasCommonYear ? preview.year : undefined,
  }
}
