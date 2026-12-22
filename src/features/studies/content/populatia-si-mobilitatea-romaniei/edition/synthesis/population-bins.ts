import { buildHistogram, sortNumbers, summarize, type ValueScale } from '@/features/map-analysis/stats/stats'
import { DOTS_RESIDENTS } from '../../findings/d01.morph.dots'

const sorted = sortNumbers(DOTS_RESIDENTS)
export const populationSummary = summarize(sorted)!

// Keep the same intervals on phones, desktops and the static HTML table.
export function populationBins(scale: ValueScale) {
  const histogram = buildHistogram(sorted, { scale, maxBins: 28 })
  const intervals = histogram.bins.map(({ x0, x1, start, end, count }, index) => ({
    from: Math.ceil(x0),
    to: index === histogram.bins.length - 1 ? Math.floor(x1) : Math.ceil(x1) - 1,
    count,
    residents: sorted.subarray(start, end).reduce((sum, n) => sum + n, 0),
  }))
  return { histogram, intervals }
}
