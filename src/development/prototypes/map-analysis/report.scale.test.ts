import { describe, expect, it } from 'vitest'
import { axisFor, axisOver, axisPosition, axisValue, hashUnit, linearTicks, logTicks, niceStep } from './report.scale'

describe('niceStep and linearTicks', () => {
  it('rounds a step up to 1, 2, 2.5 or 5 times a power of ten', () => {
    expect(niceStep(0.7)).toBe(1)
    expect(niceStep(13)).toBe(20)
    expect(niceStep(21)).toBe(25)
    expect(niceStep(260)).toBe(500)
    expect(niceStep(0.03)).toBe(0.05)
  })

  it('puts ticks on multiples of the step, inside the domain', () => {
    expect(linearTicks(0, 1400, 4)).toEqual([0, 500, 1000])
    expect(linearTicks(3, 97, 5)).toEqual([20, 40, 60, 80])
    expect(linearTicks(0, 0.3, 3)).toEqual([0, 0.1, 0.2, 0.3])
  })
})

describe('logTicks', () => {
  it('uses the powers of ten over several decades', () => {
    expect(logTicks(2_000_000, 3_100_000_000, 6)).toEqual([10_000_000, 100_000_000, 1_000_000_000])
  })

  it('skips powers when there are more than the room allows', () => {
    expect(logTicks(1, 1e9, 4)).toEqual([1, 1000, 1_000_000, 1_000_000_000])
  })

  it('adds 2 and 5 within a short range, and finer steps within a very short one', () => {
    expect(logTicks(30, 900, 8)).toEqual([50, 100, 200, 500])
    expect(logTicks(110, 290, 8)).toEqual([150, 200])
  })
})

describe('axisFor', () => {
  it('never goes below zero for values that are not negative (audit 3)', () => {
    const axis = axisFor('linear', 12, 3_043_733_325, 5)
    expect(axis.min).toBe(0)
    expect(Math.min(...axis.ticks)).toBe(0)
    expect(axis.max).toBeGreaterThanOrEqual(3_043_733_325)
  })

  it('starts near the values when they sit far from zero', () => {
    const axis = axisFor('linear', 940, 1000, 4)
    expect(axis.min).toBeGreaterThan(0)
    expect(axis.min).toBeLessThanOrEqual(940)
  })

  it('goes below zero only for negative values', () => {
    expect(axisFor('linear', -40, 100, 5).min).toBeLessThanOrEqual(-40)
  })

  it('pads a logarithmic axis without rounding it out to whole decades', () => {
    const axis = axisFor('log', 2_371_939, 3_043_733_325, 5)
    expect(axis.min).toBeLessThan(2_371_939)
    expect(axis.min).toBeGreaterThan(1_000_000)
    expect(axis.max).toBeGreaterThan(3_043_733_325)
    expect(axis.max).toBeLessThan(10_000_000_000)
    expect(axis.ticks).toEqual([10_000_000, 100_000_000, 1_000_000_000])
  })

  it('falls back to a linear axis when asked for a logarithmic one over a zero', () => {
    expect(axisFor('log', 0, 100, 4).scale).toBe('linear')
  })

  it('gives a single value some room', () => {
    const axis = axisFor('linear', 5, 5, 4)
    expect(axis.min).toBeLessThan(5)
    expect(axis.max).toBeGreaterThan(5)
    expect(axis.min).toBeGreaterThanOrEqual(0)
  })
})

describe('axisPosition and axisValue', () => {
  it('place a value by its logarithm on a logarithmic axis, and read it back', () => {
    const axis = axisOver('log', 1, 10_000, 5)
    expect(axisPosition(axis, 100)).toBeCloseTo(0.5, 12)
    expect(axisValue(axis, 0.75)).toBeCloseTo(1000, 9)
    expect(axisPosition(axis, 0)).toBeNaN()
    expect(axisPosition(axis, -3)).toBeNaN()
  })

  it('place a value in proportion on a linear axis', () => {
    const axis = axisOver('linear', 0, 200, 4)
    expect(axisPosition(axis, 50)).toBe(0.25)
    expect(axisValue(axis, 0.25)).toBe(50)
  })
})

describe('hashUnit', () => {
  it('is repeatable, within [0, 1), and spreads neighbouring codes', () => {
    const values = ['155243', '155244', '155245', '155246', '54975', '60419'].map(hashUnit)
    expect(values).toEqual(['155243', '155244', '155245', '155246', '54975', '60419'].map(hashUnit))
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
    }
    expect(new Set(values.map((value) => Math.floor(value * 20))).size).toBeGreaterThanOrEqual(4)
  })
})
