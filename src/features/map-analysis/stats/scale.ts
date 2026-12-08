import type { ValueScale } from './stats'

/**
 * The charts' axes: a domain, a position for a value, and ticks on round numbers. Pure, so the same axis serves the
 * histogram, the strips and the scatter (one series, one scale, down the whole report).
 */

export interface Axis {
  readonly scale: ValueScale
  /** In the values' own unit; on a logarithmic scale both ends are above zero. */
  readonly min: number
  readonly max: number
  readonly ticks: readonly number[]
}

const NICE = [1, 2, 2.5, 5, 10] as const

/** No axis has more ticks than this: a guard on every tick loop, whatever bounds it is given. */
const MAX_TICKS = 100

/** A bound kept within the finite doubles (an axis padded past the largest one would reach Infinity). */
function finite(value: number): number {
  return Math.min(Number.MAX_VALUE, Math.max(-Number.MAX_VALUE, value))
}

/** A logarithmic bound kept within the positive finite doubles. */
function finitePositive(value: number): number {
  return Math.min(Number.MAX_VALUE, Math.max(Number.MIN_VALUE, value))
}

function tidy(value: number): number {
  return Number.parseFloat(value.toPrecision(12)) + 0
}

/** The round step (1, 2, 2.5 or 5 × a power of ten) nearest above `rough`. */
export function niceStep(rough: number): number {
  if (!(rough > 0)) return 1
  const power = 10 ** Math.floor(Math.log10(rough))
  const fraction = rough / power
  return tidy((NICE.find((step) => step >= fraction - 1e-9) ?? 10) * power)
}

/** Multiples of a round step within `[min, max]`, about `target` of them. */
export function linearTicks(min: number, max: number, target: number): number[] {
  const low = finite(min)
  const high = finite(max)
  if (!(high > low)) return [low]
  // A range past the largest double (from −max to max) has no round step: the two bounds alone.
  const step = niceStep((high - low) / Math.max(1, target))
  const first = Math.ceil(low / step - 1e-9)
  const last = Math.floor(high / step + 1e-9)
  const count = last - first + 1
  if (!Number.isFinite(step) || !(count >= 1) || count > MAX_TICKS) return [low, high]
  return Array.from({ length: count }, (_, index) => tidy((first + index) * step))
}

/**
 * Ticks of a logarithmic axis within `[min, max]`:
 * - with three powers of ten or more in range (or two, for a target of 2 or less): the powers alone, every n-th one,
 *   n = ⌈powers ÷ target⌉, so there are at most `target`;
 * - otherwise 1, 2 and 5 times each power (1, 1.5, 2, 3, 4, 5 and 7 under 0.6 of a decade), thinned evenly to at most
 *   `target` when there are more, keeping the first: [5, 50, 500] for 5–600 and a target of 3.
 */
export function logTicks(lowest: number, highest: number, target: number): number[] {
  if (!(lowest > 0) || !(highest > lowest)) return [lowest]
  const min = finitePositive(lowest)
  const max = finitePositive(highest)
  const firstPower = Math.ceil(Math.log10(min) - 1e-9)
  const lastPower = Math.floor(Math.log10(max) + 1e-9)
  const decades = lastPower - firstPower + 1
  if (decades >= 3 || (decades === 2 && target <= 2)) {
    const every = Math.max(1, Math.ceil(decades / Math.max(1, target)))
    const ticks: number[] = []
    for (let power = firstPower; power <= lastPower && ticks.length < MAX_TICKS; power += every) ticks.push(tidy(10 ** power))
    return ticks
  }
  const multiples = Math.log10(max / min) < 0.6 ? [1, 1.5, 2, 3, 4, 5, 7] : [1, 2, 5]
  const ticks: number[] = []
  for (let power = Math.floor(Math.log10(min)); power <= lastPower + 1 && ticks.length < MAX_TICKS; power += 1) {
    for (const multiple of multiples) {
      const value = tidy(multiple * 10 ** power)
      if (Number.isFinite(value) && value >= min * (1 - 1e-9) && value <= max * (1 + 1e-9)) ticks.push(value)
    }
  }
  if (ticks.length <= target || ticks.length <= 2) return ticks
  // Too many for the room: thin them evenly, keeping the first.
  const every = Math.ceil(ticks.length / target)
  return ticks.filter((_, index) => index % every === 0)
}

/** An axis over exactly `[min, max]` (the histogram's edges are already round). */
export function axisOver(scale: ValueScale, min: number, max: number, tickTarget: number): Axis {
  return { scale, min, max, ticks: scale === 'log' ? logTicks(min, max, tickTarget) : linearTicks(min, max, tickTarget) }
}

/**
 * An axis that holds every value with a little room. Linear: from a round number at or below the minimum to one at or
 * above the maximum, and from zero when the values are not negative and start in the lower third of their range, so
 * it never shows a tick below zero for values that have none. Logarithmic: the values' extent, padded by 4 % of its
 * length in log10 (never rounded out to a whole decade, which would leave a chart half empty).
 */
export function axisFor(scale: ValueScale, min: number, max: number, tickTarget: number): Axis {
  // The padded bounds stay finite: an axis around the largest doubles would otherwise end at Infinity.
  if (scale === 'log' && min > 0) {
    if (!(max > min)) return axisOver('log', finitePositive(min / 2), finitePositive(max * 2), tickTarget)
    const pad = 10 ** (Math.log10(max / min) * 0.04)
    return axisOver('log', finitePositive(min / pad), finitePositive(max * pad), tickTarget)
  }
  if (!(max > min)) {
    const room = Math.abs(min) > 0 ? Math.abs(min) * 0.5 : 1
    return axisOver('linear', finite(min >= 0 ? Math.max(0, min - room) : min - room), finite(max + room), tickTarget)
  }
  const step = niceStep((max - min) / Math.max(1, tickTarget))
  if (!Number.isFinite(step)) return axisOver('linear', min, max, tickTarget)
  const fromZero = min >= 0 && min <= (max - min) / 2
  const low = fromZero ? 0 : tidy(Math.floor(min / step + 1e-9) * step)
  const high = tidy(Math.ceil(max / step - 1e-9) * step)
  return axisOver('linear', low, high, tickTarget)
}

/** Where a value sits along the axis, 0 at its start and 1 at its end; NaN for a value a logarithmic axis cannot show. */
export function axisPosition(axis: Axis, value: number): number {
  if (axis.scale === 'log') {
    if (!(value > 0)) return Number.NaN
    return Math.log10(value / axis.min) / Math.log10(axis.max / axis.min)
  }
  return (value - axis.min) / (axis.max - axis.min)
}

/** The value at a position along the axis (the pointer's place read back as a value). */
export function axisValue(axis: Axis, position: number): number {
  if (axis.scale === 'log') return axis.min * (axis.max / axis.min) ** position
  return axis.min + (axis.max - axis.min) * position
}

/** A repeatable number in [0, 1) from a text: a dot's jitter is the same on every render and every device. */
export function hashUnit(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  // Mix the high bits down: neighbouring codes ("155243", "155244") must not get neighbouring numbers.
  hash ^= hash >>> 15
  hash = Math.imul(hash, 2246822519)
  hash ^= hash >>> 13
  return (hash >>> 0) / 4294967296
}
