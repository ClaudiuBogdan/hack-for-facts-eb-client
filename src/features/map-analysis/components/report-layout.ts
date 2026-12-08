import { t } from '@lingui/core/macro'
import type { ReportSeries, ReportVector } from '../model/input'
import type { EntityKind } from '../stats/format'
import type { Axis } from '../stats/scale'
import type { Summary, ValueScale } from '../stats/stats'

/** Every chart's horizontal room around its plot, so the histogram, the strip and the group strips line up. */
export const PLOT_LEFT = 44
export const PLOT_RIGHT = 16

/** How many rows a list shows before „Arată toate”. */
export const LIST_LIMIT = 10

/** Below this width (the report's own, not the window's) the charts take their phone layout. */
export const NARROW_WIDTH = 520

/**
 * The width the charts are drawn for before the report is measured: on the server, and in the browser's hydration
 * render, which must match the server's HTML. The report's widest (`max-w-5xl`), which it has on a desktop: there the
 * measure changes nothing. A narrower screen redraws once measured, its charts clipped to the report until then.
 */
export const REPORT_DEFAULT_WIDTH = 1024

/** The name of the lane where a logarithmic strip puts the values it cannot place: 0 and below. */
export const ZERO_LANE_LABEL = '≤ 0'

/** A place as a list or a tooltip names it. */
export interface PlaceName {
  readonly name: string
  /** A UAT's county; empty for a group. */
  readonly context: string
}

/** What every section reads about the analysed series. */
export interface SeriesFacts {
  readonly series: ReportSeries
  readonly vector: ReportVector
  readonly summary: Summary
  readonly kind: EntityKind
  /** The scale shown: the reader's choice when the data allows it, else the series' own. */
  readonly scale: ValueScale
  readonly nameOf: (key: string) => PlaceName
  /** Selects the place (a SIRUTA code, or a group id for a group series) on the map, on the analysed series. */
  /** Absent: the host cannot show this series' places (or groups) on its map, so no list offers a link to it. */
  readonly onShow?: (key: string) => void
}

/** The words under an axis: the unit, and that the scale is logarithmic when it is. */
export function axisCaption(unit: string | undefined, axis: Pick<Axis, 'scale'>): string {
  const log = axis.scale === 'log'
  if (unit) return log ? t`${unit}, logarithmic scale` : unit
  return log ? t`logarithmic scale` : ''
}
