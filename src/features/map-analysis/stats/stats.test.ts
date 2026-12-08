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

  it('never uses the logarithmic rule on a series with a zero or a negative', () => {
    const unusual = findUnusual(sortNumbers([-1000, 0, 10, 100, 1000, 2000, 3000, 4000, 5000]), 'log', TUKEY_K)
    expect(unusual.scale).toBe('linear')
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
