import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Currency } from '@/schemas/charts'
import type { PnrrExchangeRates } from '@/schemas/pnrr-live'
import { PnrrCurrencyProvider } from '../lib/PnrrCurrencyProvider'
import { PnrrCurrencyNote } from './pnrr-currency-note'

const localeState = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ro' }))

vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  getUserLocale: () => localeState.locale,
}))

const rates = { year: 2026, months: 11, ronPerEur: 5.2079, ronPerUsd: 4.5207 }

function note(currency: Currency, given: PnrrExchangeRates | null = rates) {
  return render(
    <PnrrCurrencyProvider currency={currency} rates={given}>
      <PnrrCurrencyNote />
    </PnrrCurrencyProvider>,
  ).container.textContent
}

describe('PnrrCurrencyNote', () => {
  beforeEach(() => {
    localeState.locale = 'en'
  })

  it.each([
    [
      'EUR',
      "MIPE reports national totals in EUR. Project amounts are converted at the National Bank's average rate for 2026 (January to November): 5.2079 lei per euro.",
    ],
    [
      'RON',
      "MIPE reports project amounts in lei. National totals are converted at the National Bank's average rate for 2026 (January to November): 5.2079 lei per euro.",
    ],
    [
      'USD',
      "Amounts in dollars use the National Bank's average rates for 2026 (January to November): 5.2079 lei per euro and 4.5207 lei per dollar.",
    ],
  ] as const)('names the year, its months and the rate used for %s', (currency, text) => {
    expect(note(currency)).toBe(text)
  })

  it('leaves the months out once the year is complete, and names the year the rates come from', () => {
    expect(note('EUR', { ...rates, year: 2027, months: 12 })).toContain('average rate for 2027: 5.2079 lei per euro.')
    expect(note('EUR', { ...rates, months: 1 })).toContain('average rate for 2026 (January): 5.2079')
  })

  it('writes the numbers and the months in Romanian on the Romanian page', () => {
    localeState.locale = 'ro'
    const text = note('USD')
    expect(text).toContain('5,2079')
    expect(text).toContain('4,5207')
    expect(text).toContain('ianuarie')
    expect(text).toContain('noiembrie')
  })

  it.each(['EUR', 'RON', 'USD'] as const)('says nothing about a rate when there is none (%s)', (currency) => {
    expect(note(currency, null)).toBe('')
  })
})
