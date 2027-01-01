import { expect, it } from 'vitest'
import { placeInSpan, powersOf, spanMonths } from './year-marks.model'

it('spans whole powers of ten, two steps at least', () => {
  expect(powersOf([12_000, 6_600_000_000])).toEqual({ from: 4, to: 10 })
  expect(powersOf([5_000])).toEqual({ from: 3, to: 5 })
  expect(powersOf([])).toEqual({ from: 3, to: 5 })
})

it('places a day in twelve months, whichever month they start in', () => {
  expect(placeInSpan('2025-01-01', '2025-01')).toBe(0)
  expect(placeInSpan('2025-07-02', '2025-01')).toBeCloseTo(0.5, 2)
  expect(placeInSpan('2026-01-01', '2025-11')).toBeCloseTo(61 / 365, 3)
  expect(spanMonths('2025-11').slice(0, 3)).toEqual(['2025-11', '2025-12', '2026-01'])
})
