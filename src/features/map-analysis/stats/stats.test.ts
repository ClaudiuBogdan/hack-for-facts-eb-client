import { describe, expect, it } from 'vitest'
import publicRead from '@/features/map-viewer/model/__fixtures__/public-read-test-map.json'
import {
  DEFAULT_UNUSUAL_K,
  MAX_BINS,
  MIN_BINS,
  UNUSUAL_PRESETS,
  autoScale,
  averageRanks,
  buildGridIndex,
  buildHistogram,
  countUnusualForPresets,
  decileSkewness,
  findUnusual,
  fitTrend,
  freedmanDiaconisCount,
  lowerBound,
  nearestPoint,
  niceEdges,
  pearson,
  quantileSorted,
  rankResiduals,
  rankUnusual,
  sortNumbers,
  spearman,
  summarize,
  trendAt,
  unusualRuleScale,
  upperBound,
} from './stats'

/** Tukey's own multiplier, the „Larg” preset: the k the moved tests were written for. */
const TUKEY_K = 1.5

/** The TEST map's Cheltuieli, as the public read carries them (3,186 UATs, RON). */
function fixtureExpenses(): Float64Array {
  const rows = publicRead.data.groupedSeriesData.payload.data.trim().split('\n').slice(1)
  return sortNumbers(rows.map((row) => Number(row.split(',')[1])))
}

/** A repeatable stand-in for a random sample: a linear congruential generator in [0, 1). */
function sequence(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const sumOfCounts = (bins: readonly { readonly count: number }[]) => bins.reduce((sum, bin) => sum + bin.count, 0)

describe('sortNumbers and quantileSorted', () => {
  it('keeps the finite values, ascending', () => {
    expect([...sortNumbers([3, Number.NaN, -1, Number.POSITIVE_INFINITY, 10, 2])]).toEqual([-1, 2, 3, 10])
  })

  it('interpolates between the two nearest ranks', () => {
    const values = sortNumbers([1, 2, 3, 4])
    expect(quantileSorted(values, 0)).toBe(1)
    expect(quantileSorted(values, 0.25)).toBe(1.75)
    expect(quantileSorted(values, 0.5)).toBe(2.5)
    expect(quantileSorted(values, 0.75)).toBe(3.25)
    expect(quantileSorted(values, 1)).toBe(4)
  })

  it('reads one value as every quantile and no value as none', () => {
    expect(quantileSorted([7], 0.25)).toBe(7)
    expect(quantileSorted([], 0.5)).toBeNaN()
  })

  it('takes the middle value of an odd count and the mean of the two middle ones of an even count', () => {
    expect(quantileSorted([1, 5, 100], 0.5)).toBe(5)
    expect(quantileSorted([1, 5, 7, 100], 0.5)).toBe(6)
  })
})

describe('summarize', () => {
  it('gives the five numbers, the mean and the count, with zeros and negatives counted', () => {
    expect(summarize(sortNumbers([-1000, 0, 10, 100, 1000]))).toEqual({ n: 5, min: -1000, q1: 0, median: 10, q3: 100, max: 1000, mean: 22, zeros: 1, negatives: 1 })
  })

  it('has nothing to say about no values', () => {
    expect(summarize([])).toBeUndefined()
  })

  it('matches the TEST map: 3,186 UATs, median 14.17 mil., mean 39.31 mil.', () => {
    const summary = summarize(fixtureExpenses())!
    expect(summary.n).toBe(3186)
    expect(summary.median).toBeCloseTo(14166643.77, 2)
    expect(summary.q1).toBeCloseTo(9536012.885, 2)
    expect(summary.q3).toBeCloseTo(22833958.3075, 2)
    expect(summary.mean).toBeCloseTo(39309866.3012, 2)
    expect(summary.zeros).toBe(0)
    expect(summary.negatives).toBe(0)
  })
})

describe('autoScale', () => {
  it('is logarithmic for a long right tail of values above zero', () => {
    const next = sequence(7)
    // Log-uniform over four decades: evenly spread on a logarithmic scale, piled at the left on a linear one.
    const sample = sortNumbers(Array.from({ length: 400 }, () => 10 ** (next() * 4)))
    expect(decileSkewness(sample)).toBeGreaterThan(0.3)
    expect(autoScale(sample)).toBe('log')
  })

  it('is logarithmic for the TEST map’s Cheltuieli', () => {
    expect(autoScale(fixtureExpenses())).toBe('log')
  })

  it('is linear for an even spread', () => {
    const next = sequence(11)
    expect(autoScale(sortNumbers(Array.from({ length: 400 }, () => 100 + next() * 900)))).toBe('linear')
  })

  it('is never logarithmic with a zero or a negative', () => {
    const next = sequence(7)
    const tail = Array.from({ length: 400 }, () => 10 ** (next() * 4))
    expect(autoScale(sortNumbers([0, ...tail]))).toBe('linear')
    expect(autoScale(sortNumbers([-5, ...tail]))).toBe('linear')
  })

  it('is linear for values within one order of magnitude, and for fewer than 8 values', () => {
    expect(autoScale(sortNumbers([2, 2, 2, 2, 2, 3, 3, 4, 5, 9, 12, 19]))).toBe('linear')
    expect(autoScale(sortNumbers([1, 10, 100, 1000, 10000, 100000, 1000000]))).toBe('linear')
  })
})

describe('niceEdges', () => {
  it('puts the edges on multiples of 1, 2, 2.5 or 5 times a power of ten', () => {
    expect(niceEdges(3, 97, 10, MIN_BINS, MAX_BINS)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
    expect(niceEdges(0.12, 0.88, 16, MIN_BINS, MAX_BINS)).toEqual([0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9])
  })

  it('never starts below zero for values from zero up', () => {
    expect(niceEdges(0, 950, 12, MIN_BINS, MAX_BINS)[0]).toBe(0)
    expect(niceEdges(1, 950, 12, MIN_BINS, MAX_BINS)[0]).toBe(0)
  })

  it('keeps the count within the clamp whatever the target', () => {
    for (const target of [1, 8, 13, 40, 500]) {
      const edges = niceEdges(17, 4321, target, MIN_BINS, MAX_BINS)
      expect(edges.length - 1).toBeGreaterThanOrEqual(MIN_BINS)
      expect(edges.length - 1).toBeLessThanOrEqual(MAX_BINS)
      expect(edges[0]).toBeLessThanOrEqual(17)
      expect(edges[edges.length - 1]).toBeGreaterThanOrEqual(4321)
    }
  })

  it('covers a maximum that sits exactly on an edge without adding an empty bin', () => {
    const edges = niceEdges(0, 100, 10, MIN_BINS, MAX_BINS)
    expect(edges[edges.length - 1]).toBe(100)
  })
})

describe('buildHistogram', () => {
  it('counts every value once, with the upper edge exclusive and the maximum in the last bin', () => {
    const values = sortNumbers([0, 5, 10, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
    const histogram = buildHistogram(values, { scale: 'linear' })
    expect(sumOfCounts(histogram.bins)).toBe(values.length)
    expect(histogram.binned).toBe(values.length)
    const [first, second] = histogram.bins
    expect(first).toMatchObject({ x0: 0, x1: 10, count: 2 })
    expect(second).toMatchObject({ x0: 10, x1: 20, count: 2 })
    expect(histogram.bins[histogram.bins.length - 1]).toMatchObject({ x1: 100, count: 2 })
    // A bin is a range of indexes into the sorted values.
    expect([...values.slice(second!.start, second!.end)]).toEqual([10, 10])
  })

  it('clamps the Freedman–Diaconis count to 8–40', () => {
    const next = sequence(3)
    const wide = sortNumbers(Array.from({ length: 5000 }, () => next() ** 6 * 1000))
    expect(freedmanDiaconisCount(wide)).toBeGreaterThan(MAX_BINS)
    expect(buildHistogram(wide, { scale: 'linear' }).bins.length).toBeLessThanOrEqual(MAX_BINS)
    const few = sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(freedmanDiaconisCount(few)).toBeLessThan(MIN_BINS)
    expect(buildHistogram(few, { scale: 'linear' }).bins.length).toBeGreaterThanOrEqual(MIN_BINS)
  })

  it('takes fewer bins when the chart is narrow', () => {
    const histogram = buildHistogram(fixtureExpenses(), { scale: 'log', maxBins: 20 })
    expect(histogram.bins.length).toBeLessThanOrEqual(20)
    expect(sumOfCounts(histogram.bins)).toBe(3186)
  })

  it('falls back to Sturges when the interquartile range is zero', () => {
    expect(freedmanDiaconisCount(sortNumbers([0, 0, 0, 0, 0, 0, 0, 5, 1000]))).toBe(Math.ceil(Math.log2(9)) + 1)
  })

  it('never logs a zero or a negative: they are counted apart (audit 8)', () => {
    const histogram = buildHistogram(sortNumbers([-1000, 0, 10, 100, 1000]), { scale: 'log' })
    expect(histogram.negatives).toBe(1)
    expect(histogram.zeros).toBe(1)
    expect(histogram.binned).toBe(3)
    expect(sumOfCounts(histogram.bins)).toBe(3)
    expect(histogram.bins[0]!.x0).toBeGreaterThan(0)
    expect(histogram.bins[0]!.x0).toBeLessThanOrEqual(10)
    expect(histogram.bins[histogram.bins.length - 1]!.x1).toBeGreaterThanOrEqual(1000)
  })

  it('keeps zeros and negatives in the bins of a linear scale', () => {
    const histogram = buildHistogram(sortNumbers([-1000, 0, 10, 100, 1000]), { scale: 'linear' })
    expect(histogram.zeros).toBe(0)
    expect(histogram.negatives).toBe(0)
    expect(sumOfCounts(histogram.bins)).toBe(5)
    expect(histogram.bins[0]!.x0).toBeLessThanOrEqual(-1000)
  })

  it('cuts each decade into equal parts on a logarithmic scale', () => {
    const histogram = buildHistogram(fixtureExpenses(), { scale: 'log' })
    // 3.1 decades at ten bins a decade: Freedman–Diaconis asks for 61, the clamp gives 40, the round step 32.
    expect(histogram.bins.length).toBe(32)
    expect(sumOfCounts(histogram.bins)).toBe(3186)
    for (const bin of histogram.bins) expect(Math.log10(bin.x1 / bin.x0)).toBeCloseTo(0.1, 9)
    expect(histogram.bins.some((bin) => bin.x0 === 10_000_000)).toBe(true)
    expect(histogram.bins.some((bin) => bin.x0 === 100_000_000)).toBe(true)
  })

  it('draws one bin for values that are all the same, and none for no values', () => {
    const same = buildHistogram(sortNumbers([5, 5, 5, 5, 5, 5, 5, 5, 5]), { scale: 'linear' })
    expect(same.constant).toBe(true)
    expect(same.bins).toEqual([{ x0: 5, x1: 5, start: 0, end: 9, count: 9 }])
    expect(buildHistogram([], { scale: 'linear' }).bins).toEqual([])
    // Only zeros on a logarithmic scale: nothing to bin, all counted apart.
    expect(buildHistogram(sortNumbers([0, 0, 0]), { scale: 'log' })).toMatchObject({ bins: [], zeros: 3, binned: 0 })
  })
})

describe('findUnusual', () => {
  it('applies no rule to fewer than 8 values', () => {
    expect(findUnusual(sortNumbers([1, 2, 3, 4, 5, 6, 1000]), 'linear', TUKEY_K)).toMatchObject({ status: 'too_few', lowCount: 0, highCount: 0 })
  })

  it('says so when every value is the same', () => {
    expect(findUnusual(sortNumbers([3, 3, 3, 3, 3, 3, 3, 3]), 'linear', TUKEY_K)).toMatchObject({ status: 'constant', lowCount: 0, highCount: 0 })
  })

  it('finds what lies past Q1 − 1.5·IQR and Q3 + 1.5·IQR', () => {
    // Q1 = 3.25, Q3 = 7.75, IQR = 4.5: the fences are −3.5 and 14.5.
    const values = sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 30])
    const unusual = findUnusual(values, 'linear', TUKEY_K)
    expect(unusual).toMatchObject({ status: 'ok', scale: 'linear', lower: -3.5, upper: 14.5, lowCount: 0, highCount: 1, highStart: 9 })
  })

  it('counts a value exactly on a fence as usual', () => {
    const unusual = findUnusual(sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 14.5]), 'linear', TUKEY_K)
    // The quartiles move with the last value: Q1 = 3.25, Q3 = 7.75 still, so 14.5 is the fence itself.
    expect(unusual.upper).toBe(14.5)
    expect(unusual.highCount).toBe(0)
  })

  it('does not call varying data “zero variance”: with IQR = 0 it counts what differs (audit 5)', () => {
    const values = sortNumbers([0, 0, 0, 0, 0, 0, 0, 5, 1000])
    const unusual = findUnusual(values, autoScale(values), TUKEY_K)
    expect(unusual).toMatchObject({ status: 'concentrated', scale: 'linear', lower: 0, upper: 0, lowCount: 0, highCount: 2 })
    expect(rankUnusual(values, unusual).map((rank) => values[rank.index])).toEqual([1000, 5])
  })

  it('falls back to the raw rule on every value when fewer than 8 values are above zero', () => {
    // Seven values above zero: too few to rule on their log10, so the rule takes all nine as they are.
    const unusual = findUnusual(sortNumbers([-1000, 0, 10, 100, 1000, 2000, 3000, 4000, 5000]), 'log', TUKEY_K)
    expect(unusual).toMatchObject({ scale: 'linear', lowStart: 0, zeros: 0, negatives: 0 })
    expect(Number.isFinite(unusual.lower)).toBe(true)
  })

  it('finds low and high values alike on a logarithmic scale', () => {
    // Log10 values 0 and 6 around eight values between 2.7 and 3.3.
    const values = sortNumbers([1, 500, 630, 800, 1000, 1000, 1250, 1600, 2000, 1_000_000])
    const unusual = findUnusual(values, 'log', TUKEY_K)
    expect(unusual).toMatchObject({ status: 'ok', scale: 'log', lowCount: 1, highCount: 1 })
    expect(unusual.lower!).toBeGreaterThan(1)
    expect(unusual.upper!).toBeLessThan(1_000_000)
  })

  it('reports the true counts on the TEST map: 179 far above, 1 far below on log10; 329 above on raw values', () => {
    const values = fixtureExpenses()
    const onLog = findUnusual(values, autoScale(values), TUKEY_K)
    expect(onLog).toMatchObject({ status: 'ok', scale: 'log', highCount: 179, lowCount: 1 })
    expect(onLog.upper!).toBeCloseTo(84606338.93, 0)
    expect(onLog.lower!).toBeCloseTo(2573623.65, 0)
    expect(findUnusual(values, 'linear', TUKEY_K)).toMatchObject({ scale: 'linear', highCount: 329, lowCount: 0 })
  })

  it('ranks the farthest past its fence first, and lists every one', () => {
    const values = fixtureExpenses()
    const unusual = findUnusual(values, autoScale(values), TUKEY_K)
    const ranks = rankUnusual(values, unusual)
    expect(ranks).toHaveLength(180)
    expect(ranks[0]).toMatchObject({ index: values.length - 1, side: 'high' })
    expect(ranks.filter((rank) => rank.side === 'low')).toHaveLength(1)
    for (let index = 1; index < ranks.length; index += 1) expect(ranks[index - 1]!.distance).toBeGreaterThanOrEqual(ranks[index]!.distance)
  })
})

describe('averageRanks, spearman and pearson', () => {
  it('gives tied values the average of their ranks', () => {
    expect([...averageRanks([10, 20, 20, 30])]).toEqual([1, 2.5, 2.5, 4])
    expect([...averageRanks([5, 5, 5])]).toEqual([2, 2, 2])
  })

  it('is 1 for any rising relation and −1 for any falling one', () => {
    const x = [1, 2, 3, 4, 5, 6]
    expect(spearman(x, x.map((value) => value ** 3))).toBeCloseTo(1, 12)
    expect(spearman(x, x.map((value) => -Math.sqrt(value)))).toBeCloseTo(-1, 12)
    // Pearson's r sees that the cubic is not a line.
    expect(pearson(x, x.map((value) => value ** 3))!).toBeLessThan(0.95)
  })

  it('handles ties as the textbook does', () => {
    // Ranks x: 1, 2.5, 2.5, 4, 5; y: 1, 3, 2, 4.5, 4.5. Both have mean 3 and a sum of squares of 9.5; the sum of
    // products is 4 + 0 + 0.5 + 1.5 + 3 = 9, so r = 9 / 9.5.
    expect(spearman([1, 2, 2, 3, 4], [10, 30, 20, 40, 40])).toBeCloseTo(9 / 9.5, 12)
  })

  it('has no answer for fewer than 3 pairs or a side that does not vary', () => {
    expect(spearman([1, 2], [2, 1])).toBeUndefined()
    expect(spearman([1, 2, 3], [5, 5, 5])).toBeUndefined()
  })
})

describe('fitTrend and rankResiduals', () => {
  const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

  it('recovers a line on linear scales', () => {
    const trend = fitTrend(x, x.map((value) => 3 + 2 * value), 'linear', 'linear')!
    expect(trend.slope).toBeCloseTo(2, 12)
    expect(trend.intercept).toBeCloseTo(3, 12)
    expect(trend.r2).toBeCloseTo(1, 12)
    expect(trend.n).toBe(10)
    expect(trendAt(trend, 20)).toBeCloseTo(43, 9)
  })

  it('fits on the scales shown: a power law is a line on two logarithmic axes', () => {
    const trend = fitTrend(x, x.map((value) => 5 * value ** 1.5), 'log', 'log')!
    expect(trend.slope).toBeCloseTo(1.5, 12)
    expect(10 ** trend.intercept).toBeCloseTo(5, 9)
    expect(trendAt(trend, 100)).toBeCloseTo(5000, 6)
  })

  it('leaves out a pair a logarithmic axis cannot show, and marks its residual', () => {
    const y = x.map((value) => 4 * value)
    const trend = fitTrend([0, ...x], [7, ...y], 'log', 'log')!
    expect(trend.n).toBe(10)
    expect(trend.residuals[0]).toBeNaN()
    expect(trend.slope).toBeCloseTo(1, 12)
  })

  it('has no trend for fewer than 8 pairs or an x that does not vary', () => {
    expect(fitTrend([1, 2, 3], [1, 2, 3], 'linear', 'linear')).toBeUndefined()
    expect(fitTrend(x.map(() => 4), x, 'linear', 'linear')).toBeUndefined()
  })

  it('ranks the pairs farthest from the trend first, above and below alike', () => {
    const y = x.map((value) => 2 * value)
    y[4] = 40
    y[8] = 1
    const trend = fitTrend(x, y, 'linear', 'linear')!
    const ranks = rankResiduals(trend.residuals, 2)
    expect(ranks.map((rank) => rank.index)).toEqual([4, 8])
    expect(ranks[0]!.residual).toBeGreaterThan(0)
    expect(ranks[1]!.residual).toBeLessThan(0)
  })

  it('gives a residual as a factor on a logarithmic y axis', () => {
    const y = x.map((value) => 3 * value)
    const trend = fitTrend([...x, 5], [...y, 150], 'log', 'log')!
    const [farthest] = rankResiduals(trend.residuals, 1)
    expect(farthest!.index).toBe(10)
    // The point is about ten times the trend at its x.
    expect(10 ** farthest!.residual).toBeGreaterThan(5)
    expect(150 / trendAt(trend, 5)).toBeCloseTo(10 ** farthest!.residual, 9)
  })
})

describe('lowerBound and upperBound', () => {
  it('find the first index at or above, and above, a value', () => {
    const values = [1, 2, 2, 2, 5]
    expect(lowerBound(values, 2)).toBe(1)
    expect(upperBound(values, 2)).toBe(4)
    expect(lowerBound(values, 0)).toBe(0)
    expect(upperBound(values, 9)).toBe(5)
  })
})

describe('buildGridIndex and nearestPoint', () => {
  const x = [10, 12, 200, 200, -30]
  const y = [10, 14, 100, 100, -5]
  const index = buildGridIndex(x, y, 24)

  it('finds the nearest point within the radius', () => {
    expect(nearestPoint(index, 11, 11, 12)).toBe(0)
    expect(nearestPoint(index, 13, 15, 12)).toBe(1)
    expect(nearestPoint(index, -28, -6, 12)).toBe(4)
  })

  it('finds nothing beyond the radius', () => {
    expect(nearestPoint(index, 100, 50, 12)).toBe(-1)
  })

  it('prefers the point drawn last among those at the same place', () => {
    expect(nearestPoint(index, 201, 101, 12)).toBe(3)
  })

  it('agrees with a search over every point', () => {
    const next = sequence(5)
    const px = Array.from({ length: 500 }, () => next() * 600)
    const py = Array.from({ length: 500 }, () => next() * 300)
    const grid = buildGridIndex(px, py, 24)
    for (let probe = 0; probe < 200; probe += 1) {
      const qx = next() * 600
      const qy = next() * 300
      let best = -1
      let bestDistance = 14 * 14
      for (let candidate = 0; candidate < px.length; candidate += 1) {
        const distance = (px[candidate]! - qx) ** 2 + (py[candidate]! - qy) ** 2
        if (distance < bestDistance || (distance === bestDistance && candidate > best)) {
          best = candidate
          bestDistance = distance
        }
      }
      expect(nearestPoint(grid, qx, qy, 14)).toBe(best)
    }
  })
})

describe('the unusual rule’s presets', () => {
  it('are „Larg” 1.5, „Moderat” 2 and „Doar extremele” 3, the default', () => {
    expect(UNUSUAL_PRESETS.map((preset) => [preset.id, preset.k])).toEqual([
      ['wide', 1.5],
      ['moderate', 2],
      ['extreme', 3],
    ])
    expect(DEFAULT_UNUSUAL_K).toBe(3)
  })

  it('k = 3 on the TEST map’s Cheltuieli gives 53, the count the prototype measured', () => {
    const values = fixtureExpenses()
    const unusual = findUnusual(values, autoScale(values), DEFAULT_UNUSUAL_K)
    expect(unusual).toMatchObject({ status: 'ok', scale: 'log', k: 3, lowCount: 0, highCount: 53 })
  })

  it('counts each preset as findUnusual does, on the TEST map and on the audit’s inputs', () => {
    const inputs = [fixtureExpenses(), sortNumbers([0, 0, 0, 0, 0, 0, 0, 5, 1000]), sortNumbers([-1000, 0, 10, 100, 1000]), sortNumbers([1, 2, 3, 4, 5, 6, 1000])]
    for (const values of inputs) {
      for (const scale of ['linear', 'log'] as const) {
        const counts = countUnusualForPresets(values, scale)
        for (const preset of UNUSUAL_PRESETS) {
          const unusual = findUnusual(values, scale, preset.k)
          expect(counts[preset.id]).toBe(unusual.lowCount + unusual.highCount)
        }
      }
    }
  })

  it('counts fewer the larger k is, on the TEST map', () => {
    const values = fixtureExpenses()
    expect(countUnusualForPresets(values, autoScale(values))).toEqual({ wide: 180, moderate: 126, extreme: 53 })
  })

  it('counts what differs whatever k, when half or more of the values are alike (audit 5)', () => {
    const values = sortNumbers([0, 0, 0, 0, 0, 0, 0, 5, 1000])
    expect(countUnusualForPresets(values, autoScale(values))).toEqual({ wide: 2, moderate: 2, extreme: 2 })
    expect(findUnusual(values, autoScale(values), 3)).toMatchObject({ status: 'concentrated', scale: 'linear', lowCount: 0, highCount: 2 })
  })

  it('applies no rule to fewer than 8 values, whatever k (audit)', () => {
    for (const values of [sortNumbers([-1000, 0, 10, 100, 1000]), sortNumbers([1, 2, 3, 4, 5, 6, 1000])]) {
      expect(countUnusualForPresets(values, 'linear')).toEqual({ wide: 0, moderate: 0, extreme: 0 })
      for (const preset of UNUSUAL_PRESETS) expect(findUnusual(values, 'linear', preset.k).status).toBe('too_few')
    }
  })

  it('never logs a zero or a negative, whatever k (audit 8)', () => {
    const values = sortNumbers([-1000, 0, 10, 100, 1000, 2000, 3000, 4000, 5000])
    for (const preset of UNUSUAL_PRESETS) expect(findUnusual(values, 'log', preset.k).scale).toBe('linear')
  })

  it('measures the distance past a fence in IQRs for any k', () => {
    // Q1 = 3.25, Q3 = 7.75, IQR = 4.5; with k = 3 the upper fence is 7.75 + 13.5 = 21.25.
    const values = sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 30])
    const unusual = findUnusual(values, 'linear', 3)
    expect(unusual).toMatchObject({ k: 3, upper: 21.25, highCount: 1 })
    const [farthest] = rankUnusual(values, unusual)
    expect(farthest!.distance).toBeCloseTo((30 - 21.25) / 4.5, 12)
  })

  it('measures the distance in IQRs of log10 on a logarithmic rule, for k = 3', () => {
    // Log10 values 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 20: Q1 = 1.5 (rank 2.5), Q3 = 4 (rank 7.5), IQR = 2.5. With k = 3 the
    // upper fence is 4 + 7.5 = 11.5 on log10, so 10^20 is (20 − 11.5) / 2.5 = 3.4 IQRs past it.
    const values = sortNumbers([1, 10, 10, 100, 100, 1000, 1000, 10_000, 10_000, 100_000, 1e20])
    const unusual = findUnusual(values, 'log', 3)
    expect(unusual).toMatchObject({ status: 'ok', scale: 'log', k: 3, lowCount: 0, highCount: 1 })
    expect(Math.log10(unusual.upper!)).toBeCloseTo(11.5, 9)
    const ranks = rankUnusual(values, unusual)
    expect(ranks).toHaveLength(1)
    expect(ranks[0]).toMatchObject({ index: 10, side: 'high' })
    expect(ranks[0]!.distance).toBeCloseTo(3.4, 9)
  })

  it('keeps k within 1–6 and reads a k that is not a number as the default', () => {
    // Q1 = 3.25, Q3 = 7.75, IQR = 4.5: the upper fence is 7.75 + k · 4.5.
    const values = sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 30])
    expect(findUnusual(values, 'linear', 9)).toMatchObject({ k: 6, upper: 7.75 + 6 * 4.5 })
    expect(findUnusual(values, 'linear', 0)).toMatchObject({ k: 1, upper: 7.75 + 4.5 })
    expect(findUnusual(values, 'linear', -2)).toMatchObject({ k: 1 })
    for (const k of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(findUnusual(values, 'linear', k)).toMatchObject({ k: DEFAULT_UNUSUAL_K, upper: 7.75 + DEFAULT_UNUSUAL_K * 4.5, highCount: 1 })
    }
    // The distances follow the k applied, not the one asked for.
    const [farthest] = rankUnusual(values, findUnusual(values, 'linear', 0))
    expect(farthest!.distance).toBeCloseTo((30 - 12.25) / 4.5, 12)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// The four maths audits of 8 Dec: each expected value is derived by hand or with numpy (type-7 quantiles), as noted.
// ---------------------------------------------------------------------------------------------------------------------

describe('the unusual rule compares in log space, with inclusive fences (audit C1, I-1, M-1)', () => {
  it('counts only the two values that differ when six of eight are 5 (recompute I-1)', () => {
    // Q1 = Q3 = 5 under any quantile definition, so IQR = 0: only 1 and 1000 differ from the shared value.
    const values = sortNumbers([1, 5, 5, 5, 5, 5, 5, 1000])
    expect(autoScale(values)).toBe('log')
    const unusual = findUnusual(values, 'log', TUKEY_K)
    expect(unusual).toMatchObject({ status: 'concentrated', scale: 'log', lowCount: 1, highCount: 1 })
    expect(countUnusualForPresets(values, 'log')).toEqual({ wide: 2, moderate: 2, extreme: 2 })
    expect(rankUnusual(values, unusual).map((rank) => values[rank.index])).toEqual([1000, 1])
  })

  it('counts 12 below and 22 above for 12 × 1, 66 × 5 and 22 larger values (methodology C1)', () => {
    // 5·60^(i/22) for i = 1…22 are all above 5; with 66 of 100 values at 5, Q1 = Q3 = 5 and every other value differs.
    const larger = Array.from({ length: 22 }, (_, index) => 5 * 60 ** ((index + 1) / 22))
    const values = sortNumbers([...Array.from({ length: 12 }, () => 1), ...Array.from({ length: 66 }, () => 5), ...larger])
    expect(autoScale(values)).toBe('log')
    expect(findUnusual(values, 'log', 3)).toMatchObject({ status: 'concentrated', lowCount: 12, highCount: 22 })
  })

  it('calls a value exactly on a log fence usual (recompute M-1)', () => {
    // Log10: Q1 = log 2 (rank 3 of 9), Q3 = log 50 (rank 7), so the upper fence at k = 1.5 is log 50 + 1.5·log 25 =
    // log(50 · 125) = log 6250, exactly the largest value.
    expect(findUnusual(sortNumbers([1, 2, 2, 2, 2, 50, 50, 50, 6250]), 'log', TUKEY_K)).toMatchObject({ status: 'ok', lowCount: 0, highCount: 0 })
  })

  it('keeps the TEST map’s figures: 180 (179 high, 1 low), 126, 83, 53 on log10, 329 on raw values (numpy)', () => {
    const values = fixtureExpenses()
    const scale = unusualRuleScale(values)
    expect(scale).toBe('log')
    expect(findUnusual(values, scale, 1.5)).toMatchObject({ lowCount: 1, highCount: 179, lowStart: 0, zeros: 0 })
    expect(countUnusualForPresets(values, scale)).toEqual({ wide: 180, moderate: 126, extreme: 53 })
    expect(findUnusual(values, scale, 2.5)).toMatchObject({ lowCount: 0, highCount: 83 })
    expect(findUnusual(values, 'linear', 1.5)).toMatchObject({ lowCount: 0, highCount: 329 })
  })
})

describe('zeros and negatives stay out of a logarithmic rule (audit I1, I2)', () => {
  it('rules the TEST map with one value set to 0 on the log10 of the rest: 53 at k = 3, the 0 counted apart', () => {
    // numpy on log10 of the 3,185 positive values: 53 high at k = 3; 179 high and 0 low at k = 1.5.
    const values = fixtureExpenses()
    values[0] = 0
    values.sort()
    expect(autoScale(values)).toBe('linear')
    expect(unusualRuleScale(values)).toBe('log')
    expect(findUnusual(values, unusualRuleScale(values), 3)).toMatchObject({ status: 'ok', scale: 'log', lowStart: 1, zeros: 1, negatives: 0, lowCount: 0, highCount: 53 })
    expect(findUnusual(values, 'log', 1.5)).toMatchObject({ lowCount: 0, highCount: 179 })
  })

  it('no longer calls most of a 40 % zero series’ non-zero places unusual (numpy on the positives)', () => {
    // 600 positive integers (a 1 % growth from 100, plus 3, 5, 9 and three values in the tens of millions) and 400
    // zeros. numpy on log10 of the 600: 0 low and 1 high at k = 3, 2 low and 3 high at k = 1.5. The raw rule on all
    // 1,000 values would call 112 of the 600 unusual at k = 3.
    const positives: number[] = [3, 5, 9, 50_000_000, 80_000_000, 400_000_000]
    for (let value = 100, step = 0; step < 594; step += 1) {
      positives.push(value)
      value += Math.floor((value + 99) / 100)
    }
    const values = sortNumbers([...Array.from({ length: 400 }, () => 0), ...positives])
    expect(unusualRuleScale(values)).toBe('log')
    expect(findUnusual(values, 'log', 3)).toMatchObject({ scale: 'log', zeros: 400, lowStart: 400, lowCount: 0, highCount: 1 })
    expect(findUnusual(values, 'log', 1.5)).toMatchObject({ lowCount: 2, highCount: 3 })
    expect(findUnusual(values, 'linear', 3).highCount).toBe(112)
    const ranks = rankUnusual(values, findUnusual(values, 'log', 1.5))
    // Distances past a fence in IQRs of log10 (numpy): 1.885, 1.359, 1.205, 0.235 and 0.068.
    expect(ranks.map((rank) => values[rank.index])).toEqual([400_000_000, 80_000_000, 50_000_000, 3, 5])
  })

  it('keeps the raw rule on every value when the positives are not skewed', () => {
    // Positives 50–57 span less than a decade: linear. On all nine: Q1 = 51, Q3 = 55, IQR 4, fences 45 and 61, so the
    // 0 is far below.
    const values = sortNumbers([0, 50, 51, 52, 53, 54, 55, 56, 57])
    expect(unusualRuleScale(values)).toBe('linear')
    expect(findUnusual(values, unusualRuleScale(values), TUKEY_K)).toMatchObject({ scale: 'linear', lowStart: 0, zeros: 0, lowCount: 1, highCount: 0, lower: 45, upper: 61 })
  })
})

describe('a side that does not vary beyond rounding (recompute M-2, M-3)', () => {
  const y = [1.5, 2.25, 3.1, 4.7, 5.3, 6.9, 7.2, 8.8]

  it('gives no trend for x = 0.1 eight times, nor for a flat y', () => {
    expect(fitTrend(y.map(() => 0.1), y, 'linear', 'linear')).toBeUndefined()
    expect(fitTrend(y.map(() => 3), y, 'log', 'linear')).toBeUndefined()
    expect(fitTrend(y, y.map(() => 0.7), 'linear', 'linear')).toBeUndefined()
  })

  it('gives no Pearson r for a side of 0.1s', () => {
    expect(pearson([0.1, 0.1, 0.1], [1, 2, 3])).toBeUndefined()
    expect(pearson([1, 2, 3], [0.7, 0.7, 0.7])).toBeUndefined()
  })

  it('still fits a line on values far from zero that do vary', () => {
    // x = 10^12 + 0…9 and y = 1, 3, …, 19: an exact line of slope 2.
    const x = Array.from({ length: 10 }, (_, index) => 1e12 + index)
    const trend = fitTrend(x, x.map((_, index) => 2 * index + 1), 'linear', 'linear')!
    expect(trend.slope).toBeCloseTo(2, 9)
    expect(pearson(x, x.map((_, index) => 2 * index + 1))).toBeCloseTo(1, 12)
  })
})

describe('bin steps (audit S26, M-4)', () => {
  it('prefers the larger step when two counts are equally close to the target', () => {
    // [0, 100], target 15: step 5 gives 20 bins and step 10 gives 10, both 5 away; the larger step wins.
    expect(niceEdges(0, 100, 15, MIN_BINS, MAX_BINS)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })

  it('falls back to equal bins when 12-digit rounding would merge the edges', () => {
    // 1 + i·10^-12 for i = 0…7: a round step would round every edge to 1. Freedman–Diaconis asks for 2, the clamp 8.
    const values = sortNumbers(Array.from({ length: 8 }, (_, index) => 1 + index * 1e-12))
    const histogram = buildHistogram(values, { scale: 'linear' })
    expect(histogram.bins).toHaveLength(MIN_BINS)
    for (const bin of histogram.bins) expect(bin.x1).toBeGreaterThan(bin.x0)
    expect(sumOfCounts(histogram.bins)).toBe(8)
  })
})

// The tests audit's proposals (P0–P6): each kills a mutant the suite let live.

describe('decileSkewness, exact (audit P0)', () => {
  it('[1..9, 100]: P10 1.9, P50 5.5, P90 18.1 → (18.1 + 1.9 − 11) / 16.2 = 5/9 (numpy; Bowley would give 0)', () => {
    expect(decileSkewness(sortNumbers([1, 2, 3, 4, 5, 6, 7, 8, 9, 100]))).toBeCloseTo(5 / 9, 12)
    expect(decileSkewness(sortNumbers([-100, -9, -8, -7, -6, -5, -4, -3, -2, -1]))).toBeCloseTo(-5 / 9, 12)
  })
})

describe('autoScale boundaries (audit P1)', () => {
  it('is logarithmic at exactly 8 values (MIN_VALUES is inclusive)', () => {
    // Log10 values 0..7: decile skewness 0; raw deciles 7.3, 5500, 3.7e6: skewness ≈ 0.997 (numpy, type 7).
    expect(autoScale(sortNumbers([1, 10, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000]))).toBe('log')
  })

  it('is logarithmic for a skewed series spanning between one and two decades', () => {
    // max ÷ min = 50; Kelly raw 0.852, Kelly log10 0.372 (numpy): log.
    expect(autoScale(sortNumbers([1, 1.2, 1.5, 2, 3, 5, 10, 20, 50]))).toBe('log')
  })

  it('is logarithmic for a moderate right tail (Kelly 0.433 ≥ 0.3)', () => {
    // numpy: raw Kelly 0.4331, log10 Kelly 0.0215, max ÷ min 15.
    expect(autoScale(sortNumbers([2, 3, 4, 5, 6, 7, 8, 10, 14, 30]))).toBe('log')
  })

  it('stays linear when the log10 values are less symmetric than the raw ones (a low tail)', () => {
    // numpy: raw Kelly 0.3295, log10 Kelly −0.4926: |log| > raw → linear.
    expect(autoScale(sortNumbers([1, 2, 30, 35, 40, 45, 50, 70, 120, 150]))).toBe('linear')
  })
})

describe('Freedman–Diaconis main branch, exact (audit P2)', () => {
  it('1..100: IQR 49.5, h = 2·49.5/∛100, range 99 → ⌈∛100⌉ = 5', () => {
    expect(freedmanDiaconisCount(sortNumbers(Array.from({ length: 100 }, (_, index) => index + 1)))).toBe(5)
  })

  it('the TEST map on log10 asks for 61 bins (numpy: range 3.1083 decades, IQR of log10)', () => {
    const logs = Float64Array.from(fixtureExpenses(), (value) => Math.log10(value))
    expect(freedmanDiaconisCount(logs)).toBe(61)
  })
})

describe('niceEdges exact edges (audit P3)', () => {
  it('picks the 2.5 step when it hits the target exactly', () => {
    // Steps in range for [0, 100] within 8–40 bins: 2.5 (40), 5 (20), 10 (10); target 40 → 2.5.
    expect(niceEdges(0, 100, 40, 8, 40)).toEqual(Array.from({ length: 41 }, (_, index) => index * 2.5))
  })

  it('searches a power below the magnitude when the target is below the clamp', () => {
    // magnitude = ⌊log10 4304⌋ = 3; in-clamp counts come from steps 200 (22), 250 (18), 500 (9); target 1 → 500.
    expect(niceEdges(17, 4321, 1, 8, 40)).toEqual([0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500])
  })

  it('keeps round edges when Freedman–Diaconis asks for far more than 40 bins (FD = 137,947 by numpy)', () => {
    // 1..20 and 1,000,000: target clamped to 40 → step 25,000 gives exactly 40 bins, the first [0, 25,000) with 20 values.
    const histogram = buildHistogram(sortNumbers([...Array.from({ length: 20 }, (_, index) => index + 1), 1_000_000]), { scale: 'linear' })
    expect(histogram.bins).toHaveLength(40)
    expect(histogram.bins[0]).toMatchObject({ x0: 0, x1: 25_000, count: 20 })
    expect(histogram.bins[39]).toMatchObject({ x1: 1_000_000, count: 1 })
  })
})

describe('findUnusual boundaries (audit P4)', () => {
  it('counts a value exactly on the lower fence as usual, one just below it as unusual', () => {
    // Sorted [-3.5, 2..10]: Q1 = 3.25, Q3 = 7.75, IQR 4.5, lower fence 3.25 − 6.75 = −3.5 (numpy).
    expect(findUnusual(sortNumbers([-3.5, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 'linear', 1.5)).toMatchObject({ lower: -3.5, lowCount: 0 })
    expect(findUnusual(sortNumbers([-3.6, 2, 3, 4, 5, 6, 7, 8, 9, 10]), 'linear', 1.5)).toMatchObject({ lowCount: 1 })
  })

  it('never logs a zero minimum: it is counted apart and the rule runs on the log10 of the rest', () => {
    // The audit's P4b, under the lead's ruling 2. Log10 of the eight positives: 0..7, Q1 = 1.75, Q3 = 5.25, IQR 3.5,
    // fences −3.5 and 10.5: nothing unusual, and the 0 is not called unusual but counted apart.
    const values = sortNumbers([0, 1, 10, 100, 1000, 10_000, 100_000, 1_000_000, 10_000_000])
    expect(findUnusual(values, 'log', 1.5)).toMatchObject({ scale: 'log', lowStart: 1, zeros: 1, lowCount: 0, highCount: 0 })
    expect(Math.log10(findUnusual(values, 'log', 1.5).upper!)).toBeCloseTo(10.5, 12)
  })

  it('applies the rule at exactly 8 values', () => {
    // Q1 = 2.75, Q3 = 6.25 (type 7, n = 8), IQR 3.5, upper fence 11.5: 100 is unusual.
    expect(findUnusual(sortNumbers([1, 2, 3, 4, 5, 6, 7, 100]), 'linear', 1.5)).toMatchObject({ status: 'ok', highCount: 1, upper: 11.5 })
  })

  it('the TEST map at k = 2.5 gives 83, and the raw presets 329 / 286 / 234 (numpy)', () => {
    const values = fixtureExpenses()
    expect(findUnusual(values, autoScale(values), 2.5)).toMatchObject({ lowCount: 0, highCount: 83 })
    expect(countUnusualForPresets(values, 'linear')).toEqual({ wide: 329, moderate: 286, extreme: 234 })
  })

  it('breaks a tie in distance with the larger value first', () => {
    // [-20, 2..8, 30]: Q1 3, Q3 7, IQR 4, fences −3 and 13; both ends 4.25 IQRs out.
    const values = sortNumbers([-20, 2, 3, 4, 5, 6, 7, 8, 30])
    const ranks = rankUnusual(values, findUnusual(values, 'linear', 1.5))
    expect(ranks.map((rank) => [rank.index, rank.distance])).toEqual([
      [8, 4.25],
      [0, 4.25],
    ])
  })
})

describe('pearson exact (audit P5)', () => {
  it('x 1..5, y 2,4,5,4,5: r = 6 / √60', () => {
    expect(pearson([1, 2, 3, 4, 5], [2, 4, 5, 4, 5])).toBeCloseTo(6 / Math.sqrt(60), 12)
  })

  it('has no answer for 2 pairs', () => {
    expect(pearson([1, 2], [2, 1])).toBeUndefined()
  })
})

describe('fitTrend on noisy data (audit P6)', () => {
  const x = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  const y = [5, 7, 10, 11, 13, 15, 18, 19, 21, 23]

  it('slope 328/165, intercept 49/15, r² 26896/27027 (exact fractions; numpy polyfit / corrcoef² agree)', () => {
    const trend = fitTrend(x, y, 'linear', 'linear')!
    expect(trend.slope).toBeCloseTo(328 / 165, 12)
    expect(trend.intercept).toBeCloseTo(49 / 15, 12)
    expect(trend.r2).toBeCloseTo(26896 / 27027, 12)
  })

  it('needs 8 pairs: 7 give no trend', () => {
    expect(fitTrend(x.slice(0, 7), y.slice(0, 7), 'linear', 'linear')).toBeUndefined()
    expect(fitTrend(x.slice(0, 8), y.slice(0, 8), 'linear', 'linear')).toBeDefined()
  })

  it('ranks equal-size residuals by index (a convention)', () => {
    expect(rankResiduals([1, -1, 0.5], 3).map((rank) => rank.index)).toEqual([0, 1, 2])
  })
})

// Round 2 of the maths fixes (the re-review of 8 Dec).
describe('round 2: ties, fences and merged log edges', () => {
  it('between steps with the same bin count, prefers the tighter span (M-2)', () => {
    // [2, 18], target 8: step 2 gives 2…18 in 8 bins, step 2.5 gives 0…20 in 8 bins; same count, so the tighter span.
    expect(niceEdges(2, 18, 8, MIN_BINS, MAX_BINS)).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18])
    // Different counts at the same distance still go to the larger step (ruling 9).
    expect(niceEdges(0, 100, 15, MIN_BINS, MAX_BINS)).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
  })

  it('calls a value just past a log fence unusual (M-9)', () => {
    // The fence is log 6250 (see "calls a value exactly on a log fence usual"); 6251 is past it, Q1 and Q3 unchanged.
    expect(findUnusual(sortNumbers([1, 2, 2, 2, 2, 50, 50, 50, 6251]), 'log', TUKEY_K)).toMatchObject({ lowCount: 0, highCount: 1 })
  })

  it('keeps distinct bin edges on a log scale when 12-digit rounding would merge them (ruling 11, M-9)', () => {
    // 10^6 · (1 + i·10^-11): the edges 10^e differ only past the 12th digit, so they are shown as they are.
    const values = sortNumbers(Array.from({ length: 8 }, (_, index) => 1_000_000 * (1 + index * 1e-11)))
    const histogram = buildHistogram(values, { scale: 'log' })
    expect(histogram.bins.length).toBeGreaterThanOrEqual(MIN_BINS)
    for (const bin of histogram.bins) expect(bin.x1).toBeGreaterThan(bin.x0)
    expect(sumOfCounts(histogram.bins)).toBe(8)
  })
})

// The mutation re-run after the fix wave (analytics-math-tests.md, „Re-run after the fix wave”): one test per survivor.
describe('the unusual rule after the fix wave: survivors of the re-run', () => {
  it('R1b the fence tolerance is relative: Q1 1,000,000.1, Q3 1,000,000.2, k 1.5 → fence 1,000,000.35, a value on it is usual', () => {
    // n = 9, so Q1 and Q3 are the 3rd and 7th values (type 7). In decimals the fence is 1,000,000.2 + 1.5 × 0.1 =
    // 1,000,000.35 exactly. In doubles it comes out one ulp (1.16e-10) below, which a 1e-12 absolute tolerance does not
    // cover. FENCE_TOLERANCE's doc: "relative to the size of the numbers the fence is made from"; fences are inclusive.
    const values = [0, 0.05, 0.1, 0.12, 0.15, 0.18, 0.2, 0.25, 0.35].map((offset) => 1_000_000 + offset)
    expect(findUnusual(sortNumbers(values), 'linear', 1.5)).toMatchObject({ status: 'ok', highCount: 0 })
  })

  it('R3a falls back to the raw rule on every value when the values above zero are all alike', () => {
    // Doc: "with … all of them alike, the rule falls back to linear on every value". Raw, n = 16: Q1 (position 3.75) = 0,
    // Q3 (position 11.25) = 5, IQR 5, fences −15 and 20 at k = 3: nothing unusual, nothing counted apart.
    const values = sortNumbers([...Array.from({ length: 8 }, () => 0), ...Array.from({ length: 8 }, () => 5)])
    expect(findUnusual(values, 'log', 3)).toMatchObject({ scale: 'linear', status: 'ok', zeros: 0, lowStart: 0, lowCount: 0, highCount: 0 })
  })

  it('R3b counts the zeros and the negatives apart, each on its own', () => {
    // One negative, two zeros and eight positives (1 … 34) on log: lowStart 3, zeros 2, negatives 1.
    expect(findUnusual(sortNumbers([-5, 0, 0, 1, 2, 3, 5, 8, 13, 21, 34]), 'log', 3)).toMatchObject({ scale: 'log', lowStart: 3, zeros: 2, negatives: 1 })
  })

  it('R3c with IQR = 0 a value that differs from the shared one by any amount is outside', () => {
    // [4, 5 × 6, 5.0000000005]: Q1 = Q3 = 5 (positions 1.75 and 5.25). Doc: "every value that really differs from it,
    // by any amount, is outside", so 4 is low and 5.0000000005 is high.
    expect(findUnusual(sortNumbers([4, 5, 5, 5, 5, 5, 5, 5.0000000005]), 'linear', 3)).toMatchObject({ status: 'concentrated', lowCount: 1, highCount: 1 })
  })
})

describe('log histogram edges as shown', () => {
  it('R2a rounds a log edge to 12 significant digits: 10^7.1 shows as 12,589,254.1179', () => {
    // 10^7.1 = 12,589,254.117 941 67…; to 12 significant digits, 12,589,254.1179. The fixture's log bins step by 0.1
    // decade from 6.3 to 9.5, so 7.1 is an edge.
    expect(buildHistogram(fixtureExpenses(), { scale: 'log' }).bins.some((bin) => bin.x0 === 12_589_254.1179)).toBe(true)
  })
})
