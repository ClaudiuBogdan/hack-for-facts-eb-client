import { describe, expect, it } from 'vitest'
import { entitySearchSchema } from '@/components/entities/validation'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { entityCiteUrl, type EntityFigureSettings } from './entity-cite-url'

const YEAR: EntityFigureSettings = { year: 2025, period: 'YEAR', reportType: 'PRINCIPAL_AGGREGATED', normalization: 'total', currency: 'RON', inflationAdjusted: false }
const MONTH: EntityFigureSettings = {
  year: 2025,
  period: 'MONTH',
  month: '11',
  reportType: 'DETAILED',
  mainCreditorCui: '4267117',
  normalization: 'per_capita',
  currency: 'EUR',
  inflationAdjusted: true,
  showPeriodGrowth: true,
}
const queryOf = (settings: EntityFigureSettings, more: { readonly locale?: 'en'; readonly tab?: string } = {}) =>
  new URL(entityCiteUrl({ siteUrl: 'https://transparenta.eu', cui: '123', settings, locale: 'ro', ...more })).search

describe('entityCiteUrl', () => {
  it('names every setting in one order, the default ones and false too', () => {
    expect(queryOf(YEAR)).toBe('?year=2025&period=YEAR&report_type=PRINCIPAL_AGGREGATED&normalization=total&currency=RON&inflation_adjusted=false')
    expect(queryOf(MONTH, { locale: 'en', tab: 'contracts' })).toBe(
      '?view=contracts&year=2025&period=MONTH&month=%2211%22&report_type=DETAILED&main_creditor_cui=%224267117%22&normalization=per_capita&currency=EUR&inflation_adjusted=true&show_period_growth=true&lang=en',
    )
    expect(entityCiteUrl({ siteUrl: 'https://transparenta.eu', cui: '123', settings: YEAR, locale: 'ro', markdown: true })).toContain('/entities/123.md?year=2025')
  })

  it('is read back as the same settings, and written again as it stands', () => {
    for (const settings of [YEAR, MONTH, { ...YEAR, period: 'MONTH', month: '03' }, { ...YEAR, period: 'QUARTER', quarter: 'Q3' }]) {
      const raw = parseAppSearch(queryOf(settings))
      const read = entitySearchSchema.parse(raw)

      expect(read).toMatchObject({ year: settings.year, period: settings.period, currency: settings.currency, inflation_adjusted: settings.inflationAdjusted })
      expect([read.month, read.quarter, read.main_creditor_cui]).toEqual([settings.month, settings.quarter, settings.mainCreditorCui])
      expect(stringifyAppSearch({ ...raw, ...read })).toBe(queryOf(settings))
    }
  })

  it('repeats no creditor that is not a fiscal code', () => {
    for (const mainCreditorCui of ['abc', '1234567890123', '']) expect(queryOf({ ...YEAR, mainCreditorCui })).toBe(queryOf(YEAR))
  })
})
