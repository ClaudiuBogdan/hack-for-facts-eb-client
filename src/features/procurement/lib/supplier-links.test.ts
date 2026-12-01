import { describe, expect, it } from 'vitest'
import { REFUSED_FILTERS, queryOf, takesFilter, unreadParams } from './analytics-model'
import { READER_CATEGORIES } from './home-categories'
import { recentPeriod, yearPeriod } from './profile-period.fixture'
import { analyticsLinkOf, comparableYears, exactPrefixOf, linkCodeOf, yearThrough, type AnalyticsAsk } from './supplier-links'

const FIRM = '9813902'
const BUYER = '4364446'
const year = yearPeriod(2025)
const NOW = new Date('2026-12-01T10:00:00Z')

/** The address as the analytics page reads it: every value a string. */
const strings = (search: Readonly<Record<string, string | number | undefined>>) => Object.fromEntries(Object.entries(search).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]])))

describe('analyticsLinkOf', () => {
  it('writes each of the page’s questions as the analytics page’s own address', () => {
    const asks: readonly (readonly [AnalyticsAsk, Record<string, string | number>])[] = [
      // The head's figures, the figures band, „Cum ajunge la contracte".
      [{ tip: 'directe', furnizor: FIRM, period: year, dupa: 'inregistrari' }, { perioada: 2025, furnizor: 9813902, dupa: 'inregistrari' }],
      [{ tip: 'directe', furnizor: FIRM, period: year, dupa: 'institutie' }, { perioada: 2025, furnizor: 9813902 }],
      [{ tip: 'contracte', furnizor: FIRM, period: year, dupa: 'inregistrari' }, { tip: 'contracte', perioada: 2025, furnizor: 9813902, dupa: 'inregistrari' }],
      // The head's ways out: every year, per population.
      [{ tip: 'acorduri', furnizor: FIRM, period: 'all', dupa: 'inregistrari' }, { tip: 'acorduri', perioada: '2019-01..2026-12', furnizor: 9813902, dupa: 'inregistrari' }],
      // The sales band: the years, a year's months.
      [{ tip: 'directe', furnizor: FIRM, period: comparableYears('2026-10'), dupa: 'an' }, { perioada: '2019-01..2026-10', furnizor: 9813902, dupa: 'an' }],
      [{ tip: 'directe', furnizor: FIRM, period: yearThrough(2026, '2026-10'), dupa: 'luna' }, { perioada: '2026-01..2026-10', furnizor: 9813902, dupa: 'luna' }],
      [{ tip: 'directe', furnizor: FIRM, period: yearThrough(2024, '2026-10'), dupa: 'luna' }, { perioada: 2024, furnizor: 9813902, dupa: 'luna' }],
      // An institution's row: what it bought from the firm.
      [{ tip: 'directe', cumparator: BUYER, furnizor: FIRM, period: year, dupa: 'inregistrari' }, { perioada: 2025, cumparator: 4364446, furnizor: 9813902, dupa: 'inregistrari' }],
      [{ tip: 'contracte', cumparator: BUYER, furnizor: FIRM, period: year, dupa: 'inregistrari' }, { tip: 'contracte', perioada: 2025, cumparator: 4364446, furnizor: 9813902, dupa: 'inregistrari' }],
      // A category's row: what the firm sold in it, and who else sells it.
      [{ tip: 'directe', furnizor: FIRM, cpv: '50', period: year, dupa: 'inregistrari' }, { perioada: 2025, furnizor: 9813902, cpv: 50, dupa: 'inregistrari' }],
      [{ tip: 'directe', cpv: '50', period: year, dupa: 'firma' }, { perioada: 2025, cpv: 50, dupa: 'firma' }],
      [{ tip: 'directe', furnizor: FIRM, period: year, dupa: 'categorie' }, { perioada: 2025, furnizor: 9813902, dupa: 'categorie' }],
      // A county's row or map area.
      [{ tip: 'directe', furnizor: FIRM, judet: 'IF', period: year, dupa: 'inregistrari' }, { perioada: 2025, furnizor: 9813902, judet: 'IF', dupa: 'inregistrari' }],
    ]
    for (const [ask, search] of asks) expect(analyticsLinkOf(ask, NOW)).toEqual(search)
  })

  it('carries the last twelve months as the page’s own months, so the answer counts what the page counts', () => {
    expect(analyticsLinkOf({ tip: 'directe', furnizor: FIRM, period: recentPeriod('2026-10'), dupa: 'inregistrari' })).toEqual({ perioada: '2025-11..2026-10', furnizor: 9813902, dupa: 'inregistrari' })
  })

  it('gives an address the analytics page reads back whole: nothing unread, every filter kept', () => {
    const search = strings(analyticsLinkOf({ tip: 'contracte', cumparator: BUYER, furnizor: FIRM, period: year, dupa: 'inregistrari' }) ?? {})
    expect(unreadParams(search)).toEqual([])
    expect(queryOf(search).filters).toMatchObject({ furnizor: { values: [FIRM] }, cumparator: { values: [BUYER] } })
  })

  it('drops a link whose filter the population refuses, rather than ask a wider question', () => {
    // The buyer's county on contracts and framework agreements (PROC-003), as the analytics page's own list says.
    expect(REFUSED_FILTERS.contracte).toContain('loc')
    expect(takesFilter('contracte', 'loc')).toBe(false)
    expect(analyticsLinkOf({ tip: 'contracte', furnizor: FIRM, judet: 'IF', period: year, dupa: 'inregistrari' })).toBeNull()
    expect(analyticsLinkOf({ tip: 'acorduri', furnizor: FIRM, judet: 'IF', period: year, dupa: 'inregistrari' })).toBeNull()
  })

  it('never writes a person’s code, a code that is no fiscal code, or a withheld one into an address (D6)', () => {
    const person = '1809901221140' // 13 digits, never a valid CNP (month 99, failing check digit): the repo is public.
    expect(analyticsLinkOf({ tip: 'directe', furnizor: person, period: year, dupa: 'inregistrari' })).toBeNull()
    expect(analyticsLinkOf({ tip: 'contracte', furnizor: person, period: year, dupa: 'inregistrari' })).toBeNull()
    expect(analyticsLinkOf({ tip: 'directe', cumparator: person, furnizor: FIRM, period: year, dupa: 'inregistrari' })).toBeNull()
    for (const code of ['natural_person', 'BG206474936', '0', '', '012345']) expect(analyticsLinkOf({ tip: 'contracte', furnizor: code, period: year, dupa: 'inregistrari' })).toBeNull()
    // The page's own code, when the API answered it as withheld.
    expect(linkCodeOf({ cui: FIRM })).toBe(FIRM)
    expect(linkCodeOf({ cui: FIRM, withheld: true })).toBeNull()
    expect(analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf({ cui: FIRM, withheld: true }), period: year, dupa: 'inregistrari' })).toBeNull()
  })

  it('gives no link for a CPV prefix the analysis has no level for', () => {
    expect(analyticsLinkOf({ tip: 'directe', furnizor: FIRM, cpv: '4', period: year, dupa: 'inregistrari' })).toBeNull()
  })
})

describe('exactPrefixOf', () => {
  it('names a category’s CPV code only when the category is exactly that code', () => {
    const exact = READER_CATEGORIES.flatMap((category) => (exactPrefixOf(category) ? [category.key] : []))
    expect(exact).toEqual(['cai-ferate', 'aparare', 'medicamente', 'proiectare', 'intretinere'])
    // Several prefixes, or a division another category carves a part out of: no single code counts the row.
    const of = (key: string) => exactPrefixOf(READER_CATEGORIES.find((category) => category.key === key)!)
    expect(of('it')).toBeNull()
    expect(of('constructii')).toBeNull()
    expect(of('intretinere')).toBe('50')
  })
})
