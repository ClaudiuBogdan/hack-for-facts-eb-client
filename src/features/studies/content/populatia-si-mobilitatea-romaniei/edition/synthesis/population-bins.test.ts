import { expect, it } from 'vitest'
import places from '../places.json'
import { DOTS_RESIDENTS } from '../../findings/d01.morph.dots'
import { populationBins, populationSummary } from './population-bins'

it('uses all 2021 resident counts from the study once, including Bucharest as a single municipality', () => {
  expect(DOTS_RESIDENTS).toEqual(places.map((p) => p.p21).sort((a, b) => b - a))
  expect(populationSummary).toMatchObject({ n: 3181, min: 88, q1: 1882, median: 2894, q3: 4560, max: 1716961 })
})

it.each(['linear', 'log'] as const)('reconciles the displayed %s intervals with the locality directory', (scale) => {
  const { intervals } = populationBins(scale)
  for (const { from, to, count, residents } of intervals) {
    const matches = places.filter(({ p21 }) => from <= p21 && p21 <= to)
    expect(matches).toHaveLength(count)
    expect(matches.reduce((sum, p) => sum + p.p21, 0)).toBe(residents)
  }
  expect(intervals.reduce((sum, bin) => sum + bin.count, 0)).toBe(3181)
  expect(intervals.reduce((sum, bin) => sum + bin.residents, 0)).toBe(19_053_815)
})
