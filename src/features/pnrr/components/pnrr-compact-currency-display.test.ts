import { describe, expect, it, vi } from 'vitest'
import { formatPnrrCompactCurrencyDisplayParts } from './pnrr-compact-currency-display'

const localeState = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ro' }))

vi.mock('@/lib/utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/utils')>()
  return {
    ...actual,
    getUserLocale: () => localeState.locale,
  }
})

const rates = { year: 2026, months: 11, ronPerEur: 5, ronPerUsd: 4 }

describe('formatPnrrCompactCurrencyDisplayParts', () => {
  it.each([
    ['en', 'RON', '126.54', 'M RON'],
    ['ro', 'RON', '126,54', 'mil. RON'],
    ['en', 'EUR', '25.31', 'M EUR'],
    ['ro', 'EUR', '25,31', 'mil. EUR'],
    ['ro', 'USD', '31,64', 'mil. USD'],
  ] as const)('gives the amount and its unit apart (%s, %s)', (locale, currency, amount, unit) => {
    localeState.locale = locale

    expect(formatPnrrCompactCurrencyDisplayParts(126_544_000, { currency, rates })).toEqual({ amount, unit })
  })

  it('stays in lei, and says so, without rates', () => {
    localeState.locale = 'ro'

    expect(formatPnrrCompactCurrencyDisplayParts(126_544_000, { currency: 'EUR', rates: null })).toEqual({
      amount: '126,54',
      unit: 'mil. RON',
    })
  })
})
