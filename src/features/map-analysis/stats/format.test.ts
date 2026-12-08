import { describe, expect, it } from 'vitest'
import { formatNumber } from '@/lib/utils'
import { formatCorrelation, formatFactor, formatShare } from './format'

describe('formatShare, formatFactor and formatCorrelation', () => {
  it('gives a share with at most one decimal, and no share of nothing', () => {
    expect(formatShare(42, 1000)).toBe(`${formatNumber(4.2)}%`)
    expect(formatShare(1, 3)).toBe(`${formatNumber(33.3)}%`)
    expect(formatShare(3, 0)).toBe('–')
  })

  it('rounds a factor to fewer decimals the larger it is', () => {
    expect(formatFactor(215.4)).toBe(`×${formatNumber(215)}`)
    expect(formatFactor(12.44)).toBe(`×${formatNumber(12.4)}`)
    expect(formatFactor(0.1666)).toBe(`×${formatNumber(0.17)}`)
    expect(formatFactor(Number.POSITIVE_INFINITY)).toBe('–')
  })

  it('writes a negative correlation with a real minus sign, and none for a value that rounds to zero', () => {
    expect(formatCorrelation(-0.414)).toBe(`−${formatNumber(0.41)}`)
    expect(formatCorrelation(0.926)).toBe(formatNumber(0.93))
    expect(formatCorrelation(-0.004)).toBe(formatNumber(0))
  })
})
