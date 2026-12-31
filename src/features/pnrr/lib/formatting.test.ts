import { describe, expect, it } from 'vitest'
import { convertPnrrValue, formatPnrrCurrency } from './formatting'

const rates = { year: 2026, months: 11, ronPerEur: 5.2079, ronPerUsd: 4.5207 }

describe('PNRR currency conversion', () => {
  it('converts national totals in euros and project amounts in lei at the yearly average', () => {
    expect(convertPnrrValue(20_106_860_700, { currency: 'RON', rates }, 'EUR')).toEqual({
      amount: 20_106_860_700 * 5.2079,
      currency: 'RON',
    })
    expect(convertPnrrValue(5207.9, { currency: 'EUR', rates }).amount).toBeCloseTo(1000)
    expect(convertPnrrValue(4520.7, { currency: 'USD', rates }).amount).toBeCloseTo(1000)
    expect(convertPnrrValue(4520.7, { currency: 'USD', rates }, 'EUR').amount).toBeCloseTo(5207.9)
  })

  it('keeps an amount already in the chosen currency to the cent', () => {
    expect(convertPnrrValue(16_117_396_968.77, { currency: 'EUR', rates }, 'EUR')).toEqual({
      amount: 16_117_396_968.77,
      currency: 'EUR',
    })
    expect(convertPnrrValue(500, { currency: 'RON', rates })).toEqual({ amount: 500, currency: 'RON' })
  })

  it.each(['RON', 'EUR', 'USD'] as const)('without rates keeps the source amount and names its own unit (%s chosen)', (currency) => {
    expect(convertPnrrValue(500, { currency, rates: null })).toEqual({ amount: 500, currency: 'RON' })
    expect(convertPnrrValue(500, { currency, rates: null }, 'EUR')).toEqual({ amount: 500, currency: 'EUR' })
    expect(formatPnrrCurrency(500, { currency, rates: null })).toMatch(/500.*(RON|lei)|(RON|lei).*500/i)
  })
})
