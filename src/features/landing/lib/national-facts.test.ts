import { describe, expect, it } from 'vitest'
import { parseAdvanced } from '@/features/national-budget/analytics/lib/analytics-state'
import { NATIONAL_FACTS, formatFact, formatValue } from './national-facts'

describe('national facts', () => {
  it('writes the separators of the active locale', () => {
    expect(formatValue(1929.9, 0, 'ro')).toBe('1.930')
    expect(formatValue(1929.9, 0, 'en')).toBe('1,930')
    expect(formatValue(19.04, 2, 'ro')).toBe('19,04')
    expect(formatValue(19.04, 2, 'en')).toBe('19.04')
    // Romanian by default: the source language, and what the server renders.
    expect(formatValue(808.7, 0)).toBe('809')
  })

  it('keeps the same digits for a value on its way to the final one', () => {
    for (const fact of NATIONAL_FACTS) {
      const partial = formatValue(fact.value * 0.37, fact.digits)
      expect((partial.split(',')[1] ?? '').length).toBe(fact.digits)
      expect(formatFact(fact)).toBe(formatValue(fact.value, fact.digits))
    }
  })

  it('carries a source and a period beside every figure', () => {
    for (const fact of NATIONAL_FACTS) {
      expect(fact.publication.length).toBeGreaterThan(10)
      expect(fact.key).toBeTruthy()
    }
    expect(new Set(NATIONAL_FACTS.map((fact) => fact.key)).size).toBe(NATIONAL_FACTS.length)
  })

  it('leads every figure to a page that shows it: the same measure, period and publisher', () => {
    const links = Object.fromEntries(NATIONAL_FACTS.map(({ key, link }) => [key, link]))
    expect(links).toEqual({
      gdp: { release: 'https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-21102026-ap' },
      // The year is in the address: without it the page opens the year in progress, with other figures.
      spending: { budget: { perioada: 2025 } },
      deficit: { budget: { tip: 'sold', perioada: 2025 } },
      population: { dataset: 'POP105A' },
    })
    // As the budget page itself reads the two addresses.
    expect(parseAdvanced({ perioada: 2025 })).toMatchObject({ tip: 'cheltuieli', perioada: '2025' })
    expect(parseAdvanced({ tip: 'sold', perioada: 2025 })).toMatchObject({ tip: 'sold', perioada: '2025' })
    const gdp = NATIONAL_FACTS.find(({ key }) => key === 'gdp')!
    // The release has a table for every country: the source line, which everyone sees, says which row holds the figure.
    expect(JSON.stringify(gdp.source)).toContain('Eurostat · România, GDP mp, 2025 · prețuri curente, provizoriu')
    expect(gdp.publication).toContain('Eurostat')
  })
})
