import { describe, expect, it } from 'vitest'
import { axisFor, axisOver, axisPosition, axisValue, hashUnit, linearTicks, logTicks, niceStep } from './scale'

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

// The tests audit's proposals (P7, 8 Dec). P7a, P7b and P7e pin the code's conventions, now written in its doc comments;
// the others come by hand from the rules.
describe('axes beyond the happy path (audit P7)', () => {
  it('thins fine log ticks to the target, keeping the first', () => {
    // 100–390 is under 0.6 decades: 100, 150, 200, 300; 4 > 3 → every second.
    expect(logTicks(100, 390, 3)).toEqual([100, 200])
  })

  it('two decades and a target of 3 use 1-2-5 multiples, thinned evenly', () => {
    // 5–600: powers 10 and 100 only (2 decades), target 3 → 5, 10, 20, 50, 100, 200, 500 → every third.
    expect(logTicks(5, 600, 3)).toEqual([5, 50, 500])
  })

  it('starts at zero for values in the lower third of [0, max], not above it', () => {
    expect(axisFor('linear', 30, 100, 5).min).toBe(0)
    expect(axisFor('linear', 34, 100, 5).min).toBe(20)
  })

  it('pads a log axis by exactly 4 % of its decades', () => {
    const axis = axisFor('log', 1, 10_000, 5)
    expect(Math.log10(axis.min)).toBeCloseTo(-0.16, 12)
    expect(Math.log10(axis.max)).toBeCloseTo(4.16, 12)
  })

  it('gives a single value half its size either side', () => {
    expect(axisFor('linear', 5, 5, 4)).toMatchObject({ min: 2.5, max: 7.5 })
  })

  it('places and reads values on a linear axis that does not start at zero', () => {
    const axis = axisOver('linear', 100, 300, 4)
    expect(axisPosition(axis, 150)).toBe(0.25)
    expect(axisValue(axis, 0.25)).toBe(150)
  })
})

describe('axes at the ends of the doubles (Astra r2, blocking)', () => {
  it('keeps an axis around 1e308 or Number.MAX_VALUE finite, with a short list of finite ticks', () => {
    for (const value of [1e308, Number.MAX_VALUE]) {
      for (const scale of ['log', 'linear'] as const) {
        const axis = axisFor(scale, value, value, 6)
        expect(Number.isFinite(axis.min) && Number.isFinite(axis.max)).toBe(true)
        expect(axis.max).toBeGreaterThanOrEqual(value)
        expect(axis.min).toBeLessThanOrEqual(value)
        expect(axis.ticks.length).toBeGreaterThan(0)
        expect(axis.ticks.length).toBeLessThanOrEqual(12)
        for (const tick of axis.ticks) expect(Number.isFinite(tick)).toBe(true)
      }
    }
  })

  it('never runs without end on a bound that is not finite: the tick code clamps it to the largest double', () => {
    expect(logTicks(1e300, Number.POSITIVE_INFINITY, 6).every(Number.isFinite)).toBe(true)
    expect(logTicks(Number.MIN_VALUE, Number.MAX_VALUE, 6).length).toBeLessThanOrEqual(6)
    expect(linearTicks(-Number.MAX_VALUE, Number.MAX_VALUE, 6).every(Number.isFinite)).toBe(true)
    expect(linearTicks(0, Number.POSITIVE_INFINITY, 6).every(Number.isFinite)).toBe(true)
  })
})
