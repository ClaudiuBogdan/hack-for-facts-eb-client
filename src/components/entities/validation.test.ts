import { describe, expect, it } from 'vitest'
import { entitySearchSchema } from './validation'

describe('entitySearchSchema: the reporting period', () => {
  it('reads ?month=10 (the router hands it over as the number 10) as October', () => {
    expect(entitySearchSchema.parse({ year: 2026, period: 'MONTH', month: 10 })).toMatchObject({ month: '10' })
    expect(entitySearchSchema.parse({ period: 'MONTH', month: 9 })).toMatchObject({ month: '09' })
    expect(entitySearchSchema.parse({ period: 'MONTH', month: '03' })).toMatchObject({ month: '03' })
  })

  it('drops a value the page cannot read instead of failing the render', () => {
    const parsed = entitySearchSchema.parse({ period: 'WEEK', year: 1990, month: 13, quarter: 'Q7', normalization: 'per_capita' })

    expect(parsed.period).toBeUndefined()
    expect(parsed.year).toBeUndefined()
    expect(parsed.month).toBeUndefined()
    expect(parsed.quarter).toBeUndefined()
    expect(parsed.normalization).toBe('per_capita')
  })

  it('reads a CUI or a search term typed without quotes (the router hands over a number)', () => {
    expect(entitySearchSchema.parse({ main_creditor_cui: 4267117, expenseSearch: 65 })).toMatchObject({ main_creditor_cui: '4267117', expenseSearch: '65' })
  })

  it('drops any other key it cannot read rather than failing the page', () => {
    expect(entitySearchSchema.parse({ view: 65, lang: 'en' })).toEqual({ lang: 'en' })
  })
})

describe('values of the right type and a wrong meaning', () => {
  it('reads only a whole year: a part of one named no period and made the page a 500', () => {
    expect(entitySearchSchema.parse({ year: 2024.5 }).year).toBeUndefined()
    expect(entitySearchSchema.parse({ year: 2024 }).year).toBe(2024)
  })

  it('takes a setting only as true or false: another word is not a yes', () => {
    expect(entitySearchSchema.parse({ show_period_growth: 'no', inflation_adjusted: 'no' })).toMatchObject({ show_period_growth: undefined, inflation_adjusted: undefined })
    expect(entitySearchSchema.parse({ show_period_growth: false, inflation_adjusted: true })).toMatchObject({ show_period_growth: false, inflation_adjusted: true })
    // An address with quotes round the word (`%22true%22`) gives the word itself.
    expect(entitySearchSchema.parse({ show_period_growth: 'false', inflation_adjusted: 'true' })).toMatchObject({ show_period_growth: false, inflation_adjusted: true })
  })
})
