import { t } from '@lingui/core/macro'
import { formatBinRange } from '../stats/format'
import type { Histogram } from '../stats/stats'

/** A column of the histogram: what a logarithmic scale leaves out (below zero, zero) first, then the bins. */
export interface HistogramColumn {
  readonly kind: 'negative' | 'zero' | 'bin'
  readonly count: number
  /** Index into `histogram.bins` for a bin. */
  readonly bin?: number
  readonly label: string
}

export function histogramColumns(histogram: Histogram, unit: string | undefined): HistogramColumn[] {
  return [
    ...(histogram.negatives > 0 ? [{ kind: 'negative' as const, count: histogram.negatives, label: t`below 0` }] : []),
    ...(histogram.zeros > 0 ? [{ kind: 'zero' as const, count: histogram.zeros, label: t`exactly 0` }] : []),
    ...histogram.bins.map((bin, index) => ({ kind: 'bin' as const, count: bin.count, bin: index, label: formatBinRange(bin.x0, bin.x1, index === histogram.bins.length - 1, unit) })),
  ]
}
