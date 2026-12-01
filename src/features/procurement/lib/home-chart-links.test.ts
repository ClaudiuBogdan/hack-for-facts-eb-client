import { describe, expect, it } from 'vitest'
import { queryOf } from './analytics-model'
import { awardsSearch, buyersSearch, categoriesSearch, directMonthsSearch, sellersSearch, valueBandSearch } from './home-chart-links'

const strings = (search: Readonly<Partial<Record<string, string | number>>>) => Object.fromEntries(Object.entries(search).map(([key, value]) => [key, String(value)]))

describe('the charts’ analytics links', () => {
  it('reads back, on the analytics page, as the question it was written for', () => {
    expect(queryOf(strings(awardsSearch(2025)))).toMatchObject({ tip: 'contracte', period: { kind: 'year', year: 2025 }, dupa: { axis: 'inregistrari' } })
    expect(queryOf(strings(buyersSearch('contracte', 2025)))).toMatchObject({ tip: 'contracte', dupa: { axis: 'cumparator', level: 'cui' }, masura: 'lei' })
    expect(queryOf(strings(sellersSearch('directe', 2025)))).toMatchObject({ tip: 'directe', dupa: { axis: 'furnizor', level: 'cui' }, masura: 'lei' })
    expect(queryOf(strings(categoriesSearch('directe', 2025)))).toMatchObject({ tip: 'directe', dupa: { axis: 'cpv', level: 'diviziune' } })
    expect(queryOf(strings(directMonthsSearch(2025)))).toMatchObject({ tip: 'directe', dupa: { axis: 'timp', bucket: 'month' } })
  })

  it('opens a value band on exactly its purchases: the floor kept, the next floor left out', () => {
    expect(valueBandSearch({ min: 1_000, max: 10_000 }, 2025)).toMatchObject({ perioada: 2025, valoare: '1000..9999.99', dupa: 'inregistrari' })
    expect(queryOf(strings(valueBandSearch({ min: 270_000, max: null }, 2025) ?? {}))).toMatchObject({ tip: 'directe', valoare: { min: 270_000, max: null } })
  })
})
