import { describe, expect, it, vi } from 'vitest'
import { moneyFact, shareFact } from '../components/profile/profile-facts'
import { moneyFigure, moneyText, percentText, rankShareText } from './home-format'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

describe('money in words', () => {
  it('keeps the bani of an amount under one leu, which is never said as nothing', () => {
    expect(moneyText(0.01)).toBe('0,01\u00a0lei')
    expect(moneyFigure(0.5)).toBe('0,50')
    expect(moneyFact(0.01)).toEqual({ value: 0.01, digits: 2, unit: 'lei' })
  })

  it('rounds every other amount to its scale, and zero stays zero', () => {
    expect(moneyText(0)).toBe('0\u00a0lei')
    expect(moneyText(1.4)).toBe('1\u00a0lei')
    expect(moneyText(20_137_413.49)).toBe('20,1\u00a0mil.\u00a0lei')
    expect(moneyFact(0)).toMatchObject({ value: 0, digits: 0 })
  })
})

describe('a share as a percentage', () => {
  it('never says a part is the whole, in words or as a figure', () => {
    expect([percentText(0.996, 0), percentText(0.99996), percentText(0.9999999995, 0), rankShareText(0.996)]).toEqual(['99,6%', '99,9%', '99,9%', '99,6%'])
    expect(shareFact(0.996)).toEqual({ value: 99.6, digits: 1, unit: '%' })
  })

  it('says the whole, and every other share, as asked', () => {
    expect([percentText(1, 0), percentText(1), percentText(0.994, 0), percentText(0.367), percentText(0, 0)]).toEqual(['100%', '100,0%', '99%', '36,7%', '0%'])
    expect(shareFact(0.084, 1)).toEqual({ value: 8.4, digits: 1, unit: '%' })
  })
})
