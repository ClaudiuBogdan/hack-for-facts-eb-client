/**
 * The Analysis report's statistics: pure functions over plain numbers, no React, no formatting (the prototype's
 * `RATIONALE.md`, `src/development/prototypes/map-analysis/`, has the rules in words).
 *
 * Every function takes the values **sorted ascending** (`sortNumbers`), so a statistic never sorts again and a bin or
 * an unusual run is a range of indexes into the same array.
 */

import { ANALYSIS_REPORT_UNUSUAL_K_MAX, ANALYSIS_REPORT_UNUSUAL_K_MIN, DEFAULT_UNUSUAL_K } from '@/schemas/advanced-map-analytics'

export type ValueScale = 'linear' | 'log'

/** The fewest values a distribution, an "unusual" rule or a trend is shown for. */
export const MIN_VALUES = 8

/** The reader's quick choices for the unusual rule's multiplier: „Larg”, „Moderat”, „Doar extremele”. */
export const UNUSUAL_PRESETS = [
  { id: 'wide', k: 1.5 },
  { id: 'moderate', k: 2 },
  { id: 'extreme', k: 3 },
] as const
export type UnusualPresetId = (typeof UNUSUAL_PRESETS)[number]['id']
export { DEFAULT_UNUSUAL_K, ANALYSIS_REPORT_UNUSUAL_K_MIN, ANALYSIS_REPORT_UNUSUAL_K_MAX }
export const MIN_BINS = 8
export const MAX_BINS = 40

/** The finite values, ascending. */
export function sortNumbers(values: Iterable<number>): Float64Array {
  const finite: number[] = []
  for (const value of values) if (Number.isFinite(value)) finite.push(value)
  return Float64Array.from(finite).sort()
}

/** Quantile by linear interpolation between the two nearest ranks (Hyndman–Fan type 7, the spreadsheet's). */
export function quantileSorted(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length
  if (n === 0) return Number.NaN
  const position = Math.min(1, Math.max(0, p)) * (n - 1)
  const low = Math.floor(position)
  const high = Math.min(n - 1, low + 1)
  const lowValue = sorted[low]!
  return lowValue + (sorted[high]! - lowValue) * (position - low)
}

export interface Summary {
  readonly n: number
  readonly min: number
  readonly q1: number
  readonly median: number
  readonly q3: number
  readonly max: number
  readonly mean: number
  readonly zeros: number
  readonly negatives: number
}

export function summarize(sorted: ArrayLike<number>): Summary | undefined {
  const n = sorted.length
  if (n === 0) return undefined
  let sum = 0
  let zeros = 0
  let negatives = 0
  for (let index = 0; index < n; index += 1) {
    const value = sorted[index]!
    sum += value
    if (value === 0) zeros += 1
    else if (value < 0) negatives += 1
  }
  return {
    n,
    min: sorted[0]!,
    q1: quantileSorted(sorted, 0.25),
    median: quantileSorted(sorted, 0.5),
    q3: quantileSorted(sorted, 0.75),
    max: sorted[n - 1]!,
    mean: sum / n,
    zeros,
    negatives,
  }
}

/**
 * Kelly's skewness, from the deciles: (P90 + P10 − 2·P50) / (P90 − P10). 0 for a symmetric spread, towards 1 for a
 * long right tail. Robust: one enormous value does not move it. 0 when the deciles coincide.
 */
export function decileSkewness(sorted: ArrayLike<number>): number {
  const p10 = quantileSorted(sorted, 0.1)
  const p50 = quantileSorted(sorted, 0.5)
  const p90 = quantileSorted(sorted, 0.9)
  const spread = p90 - p10
  return spread > 0 ? (p90 + p10 - 2 * p50) / spread : 0
}

const SKEW_THRESHOLD = 0.3
const MIN_LOG_RATIO = 10

/**
 * The scale a series is read on by default. Logarithmic only when all of these hold:
 * - every value is above zero (a zero or a negative is never logged);
 * - there are at least `MIN_VALUES` values;
 * - the values span at least one order of magnitude (max ÷ min ≥ 10);
 * - the spread has a long right tail (decile skewness ≥ 0.3), and its log10 values are closer to symmetric than the raw
 *   ones: |Kelly skewness of the log10 values| < Kelly skewness of the raw values (a symmetry test, not one of evenness).
 */
export function autoScale(sorted: ArrayLike<number>): ValueScale {
  const n = sorted.length
  if (n < MIN_VALUES) return 'linear'
  const min = sorted[0]!
  const max = sorted[n - 1]!
  if (!(min > 0) || max / min < MIN_LOG_RATIO) return 'linear'
  const raw = decileSkewness(sorted)
  if (raw < SKEW_THRESHOLD) return 'linear'
  const logs = Float64Array.from(sorted, (value) => Math.log10(value))
  return Math.abs(decileSkewness(logs)) < raw ? 'log' : 'linear'
}

/** The first index whose value is ≥ `value` (the array's length when none is). */
export function lowerBound(sorted: ArrayLike<number>, value: number): number {
  let low = 0
  let high = sorted.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (sorted[middle]! < value) low = middle + 1
    else high = middle
  }
  return low
}

/** The first index whose value is > `value`. */
export function upperBound(sorted: ArrayLike<number>, value: number): number {
  let low = 0
  let high = sorted.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (sorted[middle]! <= value) low = middle + 1
    else high = middle
  }
  return low
}

// ---------------------------------------------------------------------------------------------------------------------
// Bins
// ---------------------------------------------------------------------------------------------------------------------

/** A bin `[x0, x1)` (the last one `[x0, x1]`), holding the sorted values at indexes `[start, end)`. */
export interface HistogramBin {
  readonly x0: number
  readonly x1: number
  readonly start: number
  readonly end: number
  readonly count: number
}

export interface Histogram {
  readonly scale: ValueScale
  readonly bins: readonly HistogramBin[]
  /** How many values the bins hold: every value on a linear scale, the values above zero on a logarithmic one. */
  readonly binned: number
  /** Left out of a logarithmic scale and counted apart; both 0 on a linear one. */
  readonly zeros: number
  readonly negatives: number
  /** Every binned value is the same one: a single bin, no spread to draw. */
  readonly constant: boolean
}

/**
 * The Freedman–Diaconis bin count, before any clamp: range ÷ (2 · IQR · n^(−1/3)). With no interquartile range (more
 * than half the values alike) it falls back to Sturges' count, ⌈log2 n⌉ + 1.
 */
export function freedmanDiaconisCount(sorted: ArrayLike<number>): number {
  const n = sorted.length
  if (n < 2) return 1
  const range = sorted[n - 1]! - sorted[0]!
  if (!(range > 0)) return 1
  const iqr = quantileSorted(sorted, 0.75) - quantileSorted(sorted, 0.25)
  if (!(iqr > 0)) return Math.ceil(Math.log2(n)) + 1
  return Math.ceil(range / ((2 * iqr) / Math.cbrt(n)))
}

const NICE_STEPS = [1, 2, 2.5, 5] as const

/** Rounds away the binary noise of a product of a step and an index (0.1 · 3 is a hair above 0.3). */
function tidy(value: number): number {
  return Number.parseFloat(value.toPrecision(12)) + 0
}

/**
 * Bin edges on round numbers: the step is 1, 2, 2.5 or 5 times a power of ten, and the edges are its multiples. Among
 * the steps whose bin count stays within `[minBins, maxBins]`, the one closest to `target` wins. On a logarithmic scale
 * the same rule runs on log10 values, so the edges fall on 10^(k/2), 10^(k/4), 10^(k/5), 10^(k/10) …: each decade is cut
 * into equal parts.
 */
export function niceEdges(min: number, max: number, target: number, minBins: number, maxBins: number): number[] {
  const range = max - min
  if (!(range > 0)) return [min, max]
  const magnitude = Math.floor(Math.log10(range / Math.max(1, target)))
  let best: { edges: number[]; distance: number; count: number; span: number } | undefined
  for (let power = magnitude - 1; power <= magnitude + 2; power += 1) {
    for (const fraction of NICE_STEPS) {
      const step = fraction * 10 ** power
      const first = Math.floor(min / step + 1e-9)
      let last = Math.ceil(max / step - 1e-9)
      if (last === first) last += 1
      const count = last - first
      if (count < minBins || count > maxBins) continue
      const distance = Math.abs(count - target)
      // Equally close to the target: fewer bins win (the larger step); with the same count, the tighter span (edges
      // 2…18, not 0…20); else the first found.
      const span = count * step
      if (best && !(distance < best.distance || (distance === best.distance && (count < best.count || (count === best.count && span < best.span))))) continue
      const edges = Array.from({ length: count + 1 }, (_, index) => tidy((first + index) * step))
      // Rounding to 12 digits merges edges of a range narrower than about 1e-11 of its values: not a round step then.
      if (edges.some((edge, index) => index > 0 && !(edge > edges[index - 1]!))) continue
      best = { edges, distance, count, span }
    }
  }
  if (best) return best.edges
  // No round step fits (minBins·2.5 > maxBins on a narrow chart, or a range too narrow for 12 digits): equal parts.
  const count = Math.min(maxBins, Math.max(minBins, Math.round(target)))
  return Array.from({ length: count + 1 }, (_, index) => min + (range * index) / count)
}

export interface HistogramOptions {
  readonly scale: ValueScale
  /** The most bins the chart has room for (a narrow screen); never above `MAX_BINS`. */
  readonly maxBins?: number
}

/**
 * The histogram of a series: Freedman–Diaconis count clamped to 8–40 bins (fewer when the chart is narrow), on round
 * edges. On a logarithmic scale only the values above zero are binned, on log10; zeros and negatives are counted apart.
 */
export function buildHistogram(sorted: ArrayLike<number>, options: HistogramOptions): Histogram {
  const n = sorted.length
  const log = options.scale === 'log'
  const from = log ? upperBound(sorted, 0) : 0
  const negatives = log ? lowerBound(sorted, 0) : 0
  const zeros = log ? from - negatives : 0
  const binned = n - from
  const empty: Histogram = { scale: options.scale, bins: [], binned, zeros, negatives, constant: false }
  if (binned === 0) return empty

  const transformed = new Float64Array(binned)
  for (let index = 0; index < binned; index += 1) {
    const value = sorted[from + index]!
    transformed[index] = log ? Math.log10(value) : value
  }
  const low = transformed[0]!
  const high = transformed[binned - 1]!
  if (!(high > low)) {
    const value = sorted[from]!
    return { ...empty, bins: [{ x0: value, x1: value, start: from, end: n, count: binned }], constant: true }
  }

  const maxBins = Math.max(2, Math.min(MAX_BINS, Math.floor(options.maxBins ?? MAX_BINS)))
  const minBins = Math.min(MIN_BINS, maxBins)
  const target = Math.min(maxBins, Math.max(minBins, freedmanDiaconisCount(transformed)))
  const edges = niceEdges(low, high, target, minBins, maxBins)
  // The edges in the values' own unit; on a log scale rounded to 12 digits unless that would merge two of them.
  const raised = log ? edges.map((edge) => 10 ** edge) : edges
  const tidied = log ? raised.map(tidy) : raised
  const shown = tidied.every((edge, index) => index === 0 || edge > tidied[index - 1]!) ? tidied : raised

  const bins: HistogramBin[] = []
  let start = 0
  for (let index = 0; index < edges.length - 1; index += 1) {
    const lastBin = index === edges.length - 2
    // The upper edge is exclusive, except the last bin's, which holds the maximum.
    const end = lastBin ? binned : lowerBound(transformed, edges[index + 1]!)
    bins.push({
      x0: shown[index]!,
      x1: shown[index + 1]!,
      start: from + start,
      end: from + end,
      count: end - start,
    })
    start = end
  }
  return { scale: options.scale, bins, binned, zeros, negatives, constant: false }
}

// ---------------------------------------------------------------------------------------------------------------------
// Unusual values
// ---------------------------------------------------------------------------------------------------------------------

export type UnusualStatus =
  /** Fewer than `MIN_VALUES` values: no rule is applied. */
  | 'too_few'
  /** Every value is the same. */
  | 'constant'
  /** At least half the values around the median are one and the same (IQR = 0): the rule's fences coincide. */
  | 'concentrated'
  | 'ok'

export interface Unusual {
  readonly status: UnusualStatus
  /** The scale the fences were computed on. */
  readonly scale: ValueScale
  /** The multiplier the fences were drawn with. */
  readonly k: number
  /** The fences, in the values' own unit, for display only (the rule compares on its own scale); absent for `too_few` and `constant`. */
  readonly lower?: number
  readonly upper?: number
  /** The fences and the IQR on the rule's scale (log10 units on a logarithmic one); absent with `lower` and `upper`. */
  readonly rule?: { readonly lower: number; readonly upper: number; readonly iqr: number }
  /**
   * The sorted values at `[0, lowStart)` are left out of the rule and counted apart: the zeros and negatives of a series
   * ruled on the log10 of its positive values (`zeros`, `negatives`). 0 on a linear rule, which takes every value.
   */
  readonly lowStart: number
  readonly zeros: number
  readonly negatives: number
  /** The sorted values at `[lowStart, lowEnd)` are far below, those at `[highStart, n)` far above. */
  readonly lowEnd: number
  readonly highStart: number
  readonly lowCount: number
  readonly highCount: number
}

/**
 * The scale the unusual rule runs on: `autoScale` of the values above zero. A zero or a negative never decides it, so one
 * place reporting 0 does not switch a whole skewed series to raw values (audit, methodology I1 and I2).
 *
 * The decision still has hard thresholds (max ÷ min ≥ 10, Kelly ≥ 0.3): two near-identical series can fall either side
 * of one and get different counts. That is accepted; no smoothing makes a yes/no rule continuous.
 */
export function unusualRuleScale(sorted: ArrayLike<number>): ValueScale {
  const from = upperBound(sorted, 0)
  return autoScale(Array.prototype.slice.call(sorted, from) as number[])
}

/**
 * The rule's comparisons allow this much, relative to the size of the numbers the fence is made from, so a value that is
 * on a fence in exact arithmetic is not pushed out by one ulp of rounding (10^(log10 5) is 5 plus one ulp). Fences are
 * inclusive: only a value past a fence by more than this is unusual.
 */
const FENCE_TOLERANCE = 1e-12

/**
 * Tukey's fences (the report passes the reader's or the author's k, `DEFAULT_UNUSUAL_K` by default): a value is unusual
 * when it lies below Q1 − k·IQR or above Q3 + k·IQR; a value on a fence is not. Pass the series' rule scale
 * (`unusualRuleScale`), never the one the reader switched the chart to: the count does not move with a display choice.
 *
 * - Linear: the quartiles and the comparisons are on the raw values, every value included.
 * - Logarithmic: the quartiles, the fences and the comparisons are all on log10 values (never converted back to compare).
 *   Only the values above zero enter the rule; the zeros and negatives are counted apart (`zeros`, `negatives`),
 *   as the histogram counts them. With fewer than `MIN_VALUES` values above zero, or all of them alike, the rule falls
 *   back to linear on every value.
 *
 * With IQR = 0 (`concentrated`) at least half the values share one value, and every value that really differs from it
 * is outside: the comparison is then exact, on the raw values. The caller words the counts differently („N au altă
 * valoare”).
 *
 * `k` is kept within 1–6; a k that is not a finite number is `DEFAULT_UNUSUAL_K`. `Unusual.k` is the k applied.
 */
export function findUnusual(sorted: ArrayLike<number>, scale: ValueScale, requestedK: number): Unusual {
  const k = Number.isFinite(requestedK) ? Math.min(ANALYSIS_REPORT_UNUSUAL_K_MAX, Math.max(ANALYSIS_REPORT_UNUSUAL_K_MIN, requestedK)) : DEFAULT_UNUSUAL_K
  const n = sorted.length
  const none = { k, lowStart: 0, zeros: 0, negatives: 0, lowEnd: 0, highStart: n, lowCount: 0, highCount: 0 }
  if (n < MIN_VALUES) return { status: 'too_few', scale, ...none }
  if (sorted[0] === sorted[n - 1]) return { status: 'constant', scale, ...none }
  const from = upperBound(sorted, 0)
  const log = scale === 'log' && n - from >= MIN_VALUES && sorted[from]! < sorted[n - 1]!
  const start = log ? from : 0
  const ruled = n - start
  // The values the rule compares, ascending: log10 of the positives on a logarithmic rule, the raw values otherwise.
  const transformed = new Float64Array(ruled)
  for (let index = 0; index < ruled; index += 1) transformed[index] = log ? Math.log10(sorted[start + index]!) : sorted[start + index]!
  const low = quantileSorted(transformed, 0.25)
  const high = quantileSorted(transformed, 0.75)
  const iqr = high - low
  const lowerFence = low - k * iqr
  const upperFence = high + k * iqr
  let lowEnd: number
  let highStart: number
  let lower: number
  let upper: number
  if (iqr > 0) {
    const tolerance = FENCE_TOLERANCE * Math.max(Math.abs(low), Math.abs(high), k * iqr)
    lowEnd = start + lowerBound(transformed, lowerFence - tolerance)
    highStart = start + upperBound(transformed, upperFence + tolerance)
    lower = log ? 10 ** lowerFence : lowerFence
    upper = log ? 10 ** upperFence : upperFence
  } else {
    // The shared value itself, read from the raw values: what differs from it, by any amount, is outside.
    const raw = Array.prototype.slice.call(sorted, start) as number[]
    lower = quantileSorted(raw, 0.25)
    upper = quantileSorted(raw, 0.75)
    lowEnd = start + lowerBound(raw, lower)
    highStart = start + upperBound(raw, upper)
  }
  const negatives = log ? lowerBound(sorted, 0) : 0
  return {
    status: iqr > 0 ? 'ok' : 'concentrated',
    scale: log ? 'log' : 'linear',
    k,
    lower,
    upper,
    rule: { lower: lowerFence, upper: upperFence, iqr },
    lowStart: start,
    zeros: start - negatives,
    negatives,
    lowEnd,
    highStart,
    lowCount: lowEnd - start,
    highCount: n - highStart,
  }
}

/** How many values each preset would call unusual, on the series' rule scale: the counts „Cum alegem” shows. */
export function countUnusualForPresets(sorted: ArrayLike<number>, scale: ValueScale): Record<UnusualPresetId, number> {
  const count = (k: number) => {
    const unusual = findUnusual(sorted, scale, k)
    return unusual.lowCount + unusual.highCount
  }
  const [wide, moderate, extreme] = UNUSUAL_PRESETS
  return { wide: count(wide.k), moderate: count(moderate.k), extreme: count(extreme.k) }
}

export interface UnusualRank {
  /** Index into the sorted values. */
  readonly index: number
  readonly side: 'low' | 'high'
  /** How far past its fence, in IQRs of the rule's scale (in the scale's own units when IQR = 0). */
  readonly distance: number
}

/** The unusual values, the farthest past its fence first; ties keep the larger value first. */
export function rankUnusual(sorted: ArrayLike<number>, unusual: Unusual): UnusualRank[] {
  if (unusual.rule === undefined) return []
  const log = unusual.scale === 'log'
  const read = log ? Math.log10 : (value: number) => value
  const { lower, upper, iqr } = unusual.rule
  const unit = iqr > 0 ? iqr : 1
  const ranks: UnusualRank[] = []
  for (let index = unusual.lowStart; index < unusual.lowEnd; index += 1) {
    ranks.push({ index, side: 'low', distance: (lower - read(sorted[index]!)) / unit })
  }
  for (let index = unusual.highStart; index < sorted.length; index += 1) {
    ranks.push({ index, side: 'high', distance: (read(sorted[index]!) - upper) / unit })
  }
  return ranks.sort((a, b) => b.distance - a.distance || b.index - a.index)
}

// ---------------------------------------------------------------------------------------------------------------------
// Two series
// ---------------------------------------------------------------------------------------------------------------------

/** Ranks from 1, ties sharing the average of the ranks they cover. */
export function averageRanks(values: ArrayLike<number>): Float64Array {
  const n = values.length
  const order = Array.from({ length: n }, (_, index) => index).sort((a, b) => values[a]! - values[b]!)
  const ranks = new Float64Array(n)
  let start = 0
  while (start < n) {
    let end = start + 1
    while (end < n && values[order[end]!] === values[order[start]!]) end += 1
    const rank = (start + end + 1) / 2
    for (let index = start; index < end; index += 1) ranks[order[index]!] = rank
    start = end
  }
  return ranks
}

/**
 * Whether a side's sum of squared deviations is rounding noise, not variation: below what a few ulps of its largest
 * value would give over `n` values. The float mean of eight 0.1s is one ulp off 0.1, so a constant side has a sum of
 * squares of about 1e-33, not 0.
 */
function negligibleSpread(sumOfSquares: number, n: number, largest: number): boolean {
  const noise = 4 * Number.EPSILON * largest
  return !(sumOfSquares > n * noise * noise)
}

/** Pearson's r; undefined with fewer than 3 pairs or when either side does not vary (beyond rounding). */
export function pearson(x: ArrayLike<number>, y: ArrayLike<number>): number | undefined {
  const n = Math.min(x.length, y.length)
  if (n < 3) return undefined
  let meanX = 0
  let meanY = 0
  let largestX = 0
  let largestY = 0
  for (let index = 0; index < n; index += 1) {
    meanX += x[index]!
    meanY += y[index]!
    largestX = Math.max(largestX, Math.abs(x[index]!))
    largestY = Math.max(largestY, Math.abs(y[index]!))
  }
  meanX /= n
  meanY /= n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let index = 0; index < n; index += 1) {
    const dx = x[index]! - meanX
    const dy = y[index]! - meanY
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  if (negligibleSpread(sxx, n, largestX) || negligibleSpread(syy, n, largestY)) return undefined
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)))
}

/** Spearman's rank correlation, ties ranked by their average: Pearson's r of the ranks. */
export function spearman(x: ArrayLike<number>, y: ArrayLike<number>): number | undefined {
  const n = Math.min(x.length, y.length)
  if (n < 3) return undefined
  const take = (values: ArrayLike<number>) => (values.length === n ? values : Float64Array.from({ length: n }, (_, index) => values[index]!))
  return pearson(averageRanks(take(x)), averageRanks(take(y)))
}

export interface Trend {
  readonly xScale: ValueScale
  readonly yScale: ValueScale
  readonly slope: number
  readonly intercept: number
  /** How many pairs the line was fitted on (those both scales can show). */
  readonly n: number
  /** The share of the variation the line accounts for, on the scales shown. */
  readonly r2: number
  /** For every pair given: y − ŷ on the y scale shown (log10 units on a logarithmic one); NaN for a pair left out. */
  readonly residuals: Float64Array
}

const onScale = (value: number, scale: ValueScale): number => (scale === 'log' ? (value > 0 ? Math.log10(value) : Number.NaN) : value)

/** The trend's value at `x`, in y's own unit. */
export function trendAt(trend: Pick<Trend, 'xScale' | 'yScale' | 'slope' | 'intercept'>, x: number): number {
  const fitted = trend.intercept + trend.slope * onScale(x, trend.xScale)
  return trend.yScale === 'log' ? 10 ** fitted : fitted
}

/**
 * Ordinary least squares on the scales shown: y′ = a + b·x′, where x′ and y′ are log10 on a logarithmic axis. A pair
 * with a value a logarithmic axis cannot show (≤ 0) is left out. Undefined with fewer than `MIN_VALUES` pairs or when
 * either side does not vary (beyond rounding): a flat y has no relation to x to show.
 */
export function fitTrend(x: ArrayLike<number>, y: ArrayLike<number>, xScale: ValueScale, yScale: ValueScale): Trend | undefined {
  const total = Math.min(x.length, y.length)
  const tx = new Float64Array(total)
  const ty = new Float64Array(total)
  let n = 0
  let meanX = 0
  let meanY = 0
  for (let index = 0; index < total; index += 1) {
    const a = onScale(x[index]!, xScale)
    const b = onScale(y[index]!, yScale)
    tx[index] = a
    ty[index] = b
    if (Number.isFinite(a) && Number.isFinite(b)) {
      n += 1
      meanX += a
      meanY += b
    }
  }
  if (n < MIN_VALUES) return undefined
  meanX /= n
  meanY /= n
  let sxy = 0
  let sxx = 0
  let syy = 0
  let largestX = 0
  let largestY = 0
  for (let index = 0; index < total; index += 1) {
    const a = tx[index]!
    const b = ty[index]!
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue
    sxy += (a - meanX) * (b - meanY)
    sxx += (a - meanX) ** 2
    syy += (b - meanY) ** 2
    largestX = Math.max(largestX, Math.abs(a))
    largestY = Math.max(largestY, Math.abs(b))
  }
  if (negligibleSpread(sxx, n, largestX) || negligibleSpread(syy, n, largestY)) return undefined
  const slope = sxy / sxx
  const intercept = meanY - slope * meanX
  const residuals = new Float64Array(total)
  let sse = 0
  for (let index = 0; index < total; index += 1) {
    const a = tx[index]!
    const b = ty[index]!
    const residual = Number.isFinite(a) && Number.isFinite(b) ? b - (intercept + slope * a) : Number.NaN
    residuals[index] = residual
    if (Number.isFinite(residual)) sse += residual * residual
  }
  return { xScale, yScale, slope, intercept, n, r2: Math.max(0, 1 - sse / syy), residuals }
}

export interface ResidualRank {
  /** Index into the pairs given to `fitTrend`. */
  readonly index: number
  readonly residual: number
}

/** The pairs farthest from the trend, by the size of the residual, the farthest first. */
export function rankResiduals(residuals: ArrayLike<number>, limit: number): ResidualRank[] {
  const ranks: ResidualRank[] = []
  for (let index = 0; index < residuals.length; index += 1) {
    const residual = residuals[index]!
    if (Number.isFinite(residual)) ranks.push({ index, residual })
  }
  return ranks.sort((a, b) => Math.abs(b.residual) - Math.abs(a.residual) || a.index - b.index).slice(0, Math.max(0, limit))
}

// ---------------------------------------------------------------------------------------------------------------------
// Hit test
// ---------------------------------------------------------------------------------------------------------------------

/** Points bucketed in square cells, so the nearest point to a pointer is found among a few cells, not all points. */
export interface GridIndex {
  readonly cell: number
  readonly cells: ReadonlyMap<number, readonly number[]>
  readonly x: ArrayLike<number>
  readonly y: ArrayLike<number>
}

/** One number per cell; the offset keeps a cell left of or above the origin apart from its mirror. */
const cellKey = (column: number, row: number): number => (column + 32768) * 65536 + (row + 32768)

export function buildGridIndex(x: ArrayLike<number>, y: ArrayLike<number>, cell = 24): GridIndex {
  const cells = new Map<number, number[]>()
  const n = Math.min(x.length, y.length)
  for (let index = 0; index < n; index += 1) {
    const px = x[index]!
    const py = y[index]!
    if (!Number.isFinite(px) || !Number.isFinite(py)) continue
    const key = cellKey(Math.floor(px / cell), Math.floor(py / cell))
    const bucket = cells.get(key)
    if (bucket) bucket.push(index)
    else cells.set(key, [index])
  }
  return { cell, cells, x, y }
}

/** The index of the point nearest to (px, py) within `radius`, or −1. Later points win a tie: they are drawn on top. */
export function nearestPoint(index: GridIndex, px: number, py: number, radius: number): number {
  const { cell } = index
  const reach = Math.ceil(radius / cell)
  const column = Math.floor(px / cell)
  const row = Math.floor(py / cell)
  let best = -1
  let bestDistance = radius * radius
  for (let dc = -reach; dc <= reach; dc += 1) {
    for (let dr = -reach; dr <= reach; dr += 1) {
      const bucket = index.cells.get(cellKey(column + dc, row + dr))
      if (!bucket) continue
      for (const candidate of bucket) {
        const distance = (index.x[candidate]! - px) ** 2 + (index.y[candidate]! - py) ** 2
        if (distance < bestDistance || (distance === bestDistance && candidate > best)) {
          best = candidate
          bestDistance = distance
        }
      }
    }
  }
  return best
}
