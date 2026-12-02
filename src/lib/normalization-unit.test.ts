import { describe, expect, it } from 'vitest'
import { formatValueWithUnit, getNormalizationUnit } from './utils'

/** The one unit label of a money value: currency, per capita, then real and the API's CPI base year. */
describe('getNormalizationUnit with real values', () => {
  it.each([
    [{ normalization: 'total' }, 'RON'],
    [{ normalization: 'total', inflation_adjusted: true, real_base_year: 2025 }, 'RON (real 2025)'],
    [{ normalization: 'per_capita', inflation_adjusted: true, real_base_year: 2025 }, 'RON/capita (real 2025)'],
    [{ normalization: 'total', currency: 'EUR', inflation_adjusted: true, real_base_year: 2025 }, 'EUR (real 2025)'],
    [{ normalization: 'per_capita_euro', inflation_adjusted: true, real_base_year: 2024 }, 'EUR/capita (real 2024)'],
    // Real unavailable (not applied): the label is nominal, whatever the base year.
    [{ normalization: 'total', inflation_adjusted: false, real_base_year: 2025 }, 'RON'],
    // Real, with no base year from the API: real, naming no year.
    [{ normalization: 'total', inflation_adjusted: true, real_base_year: null }, 'RON (real)'],
    [{ normalization: 'total', inflation_adjusted: true }, 'RON (real)'],
    // Growth and % of GDP are not money.
    [{ normalization: 'total', show_period_growth: true, inflation_adjusted: true, real_base_year: 2025 }, '%'],
  ] as const)('%o → %s', (options, unit) => {
    expect(getNormalizationUnit(options)).toBe(unit)
  })

  it('formats an amount in a real unit as its currency plus the suffix', () => {
    expect(formatValueWithUnit(8_510_000, 'RON (real 2025)', 'standard')).toMatch(/^.*RON.* \(real 2025\)$/)
    expect(formatValueWithUnit(3_820, 'RON/capita (real 2025)', 'standard')).toMatch(/RON.*\/capita \(real 2025\)$/)
  })
})
