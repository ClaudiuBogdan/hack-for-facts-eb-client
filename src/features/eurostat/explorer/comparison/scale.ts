import type { Observation } from '@/features/eurostat/model'
import { niceScale } from '@/features/statistics/lib/period-chart'

/** Room above and below the scale, so a label on an extreme value stays inside the plot. */
const INSET = 0.05

export type Scale = {
  readonly ticks: readonly number[]
  /** The height of a value as a fraction from the top. Outside 0–1 when the scale does not reach it. */
  readonly y: (value: number) => number
}

export function scaleOf(points: readonly Observation[]): Scale {
  // Reduced, not spread: a monthly series of every state has more values than a call may have arguments.
  const [low, high] = points.reduce(
    ([least, most], { value }) => (value === null ? [least, most] : [Math.min(least, value), Math.max(most, value)]),
    [Infinity, -Infinity]
  )
  const { from, to, ticks } = niceScale(low, high, 6)
  return {
    ticks,
    y: (value) => INSET + ((1 - 2 * INSET) * (to - value)) / (to - from || 1),
  }
}

export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))

/**
 * Label heights as close as possible to the wanted ones, at least `gap` apart and in the same order. Labels that would
 * touch are pooled and centred on their mean. `wanted` is sorted from the top.
 */
export function spread(wanted: readonly number[], gap: number): readonly number[] {
  const pools: { sum: number; count: number }[] = []
  wanted.forEach((height, index) => {
    let pool = { sum: height - index * gap, count: 1 }
    let last = pools.pop()
    while (last && last.sum / last.count > pool.sum / pool.count) {
      pool = { sum: pool.sum + last.sum, count: pool.count + last.count }
      last = pools.pop()
    }
    if (last) pools.push(last)
    pools.push(pool)
  })
  const lowest = 1 - gap / 2 - (wanted.length - 1) * gap
  return pools
    .flatMap(({ sum, count }) => Array.from({ length: count }, () => clamp(sum / count, gap / 2, lowest)))
    .map((start, index) => start + index * gap)
}
