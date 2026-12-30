import { describe, expect, it, vi } from 'vitest'
import { moneyFact } from '../components/profile/profile-facts'
import { moneyFigure, moneyText } from './home-format'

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
