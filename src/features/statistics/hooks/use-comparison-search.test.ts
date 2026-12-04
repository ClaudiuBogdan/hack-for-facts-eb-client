import { describe, expect, it } from 'vitest'
import { clearedComparisonSearch, showsComparisonExample } from './use-comparison-search'

describe('showsComparisonExample', () => {
  it('shows the example on a bare address', () => {
    expect(showsComparisonExample({})).toBe(true)
  })

  it('shows the example when the address carries only site-wide settings', () => {
    expect(showsComparisonExample({ lang: 'en' })).toBe(true)
    expect(showsComparisonExample({ currency: 'EUR', inflation_adjusted: true })).toBe(true)
  })

  it('leaves the example once the address names any of the comparison', () => {
    expect(showsComparisonExample({ lang: 'en', cod: 'POP107D' })).toBe(false)
    expect(showsComparisonExample({ vedere: 'schimbare' })).toBe(false)
  })
})

describe('clearedComparisonSearch', () => {
  it('drops the comparison and keeps the site-wide settings', () => {
    expect(
      clearedComparisonSearch({
        lang: 'en',
        currency: 'EUR',
        cod: 'POP107D',
        teritorii: ['LAU:179132'],
        perioada: '2024',
        din: '2020',
        clasificari: ['D0:100'],
        unitate: '0',
        frecventa: 'ANNUAL',
        vedere: 'valori',
      }),
    ).toEqual({ lang: 'en', currency: 'EUR' })
  })
})
