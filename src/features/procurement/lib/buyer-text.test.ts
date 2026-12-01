import { describe, expect, it, vi } from 'vitest'
import { i18n } from '@lingui/core'
import { buyerDirectCategories, buyerProfile } from './buyer.fixture'
import {
  balanceLede,
  buyerKind,
  changeText,
  countyShareLede,
  decemberLede,
  headSentence,
  procedureLede,
  concentrationLede,
  concentrationOf,
  steadyLede,
  whatLede,
  whereLede,
  yearsLede,
} from './buyer-text'
import { recentPeriod, yearPeriod } from './profile-period.fixture'

vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

/**
 * The page's sentences hold for any buyer: each is computed from the read,
 * uses Romanian noun-count grammar („12 contracte", „21 de contracte"), and is
 * left out when the data would contradict it.
 */

const none = { count: 0, valued: 0, value: null, suppliers: 0 } as const

describe('the head', () => {
  it('says what the buyer is, where, and what it bought in the year', () => {
    expect(headSentence(buyerProfile({ frameworks: 0 }))).toBe(
      'Oraș din județul Ilfov, cu 22.660 de locuitori. În 2025 a făcut 293 de achiziții directe, de 36,4\u00a0mil.\u00a0lei fără TVA, și a atribuit 12 contracte.',
    )
  })

  it('says the framework agreements beside the awards: the contracts’ list counts both (the 89 and 90 of Sectorul 5)', () => {
    expect(headSentence(buyerProfile())).toBe(
      'Oraș din județul Ilfov, cu 22.660 de locuitori. În 2025 a făcut 293 de achiziții directe, de 36,4\u00a0mil.\u00a0lei fără TVA, a atribuit 12 contracte și a semnat 1 acord-cadru.',
    )
    expect(headSentence(buyerProfile({ direct: none, frameworks: 4 }))).toContain('În 2025 a atribuit 12 contracte și a semnat 4 acorduri-cadru.')
  })

  it('names a hospital, a buyer the budget platform does not know, and a year with nothing', () => {
    const hospital = buyerProfile({
      county: 'B',
      identity: { ...buyerProfile().identity, entityType: 'health', isTownHall: false, population: null },
      awards: { ...none, count: 0 },
    })
    // No award in the year, one framework agreement: said, so the year does not read as only direct.
    expect(headSentence(hospital)).toBe(
      'Unitate sanitară din București. În 2025 a făcut 293 de achiziții directe, de 36,4\u00a0mil.\u00a0lei fără TVA, și a semnat 1 acord-cadru.',
    )
    const unknown = buyerProfile({ identity: { ...buyerProfile().identity, entityType: null, isTownHall: false }, county: null })
    expect(buyerKind(unknown.identity)).toBe('Cumpărător public')
    expect(headSentence(buyerProfile({ direct: none, awards: none, frameworks: 0 }))).toContain('În 2025 nu are achiziții publicate în SEAP.')
    expect(headSentence(buyerProfile({ direct: none, awards: none, frameworks: 3 }))).toContain('În 2025 a semnat 3 acorduri-cadru.')
  })

  it('names a county council, a sector town hall and a state company for what they are', () => {
    const identity = buyerProfile().identity
    const council = buyerProfile({ county: 'CJ', identity: { ...identity, name: 'Județul Cluj', place: { kind: 'county', name: 'CLUJ', countyCode: 'CJ', countyName: 'CLUJ' }, population: { year: 2025, value: 745_520 } } })
    expect(headSentence(council)).toMatch(/^Consiliu județean, cu 745.520 de locuitori în județ\./)
    expect(buyerKind({ ...identity, place: { kind: 'sector', name: 'SECTORUL 3', countyCode: 'B', countyName: 'BUCUREȘTI' } })).toBe('Primărie de sector')
    expect(buyerKind({ ...identity, isTownHall: false, entityType: 'public_entity', name: 'Compania Naţională de Administrare a Infrastructurii Rutiere S.A.' })).toBe('Companie')
    expect(buyerKind({ ...identity, isTownHall: false, entityType: null, name: 'Regia Nationala a Padurilor Romsilva RA' })).toBe('Regie autonomă')
  })

  it('does not call a CUI with no record since 2019 a buyer', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    const supplier = buyerProfile({ identity: { ...buyerProfile().identity, entityType: null, isTownHall: false }, direct: none, awards: none, frameworks: 0, directYears: [], awardYears: [] })
    expect(headSentence(supplier)).toBe('Nu apare ca cumpărător în SEAP din 2019 încoace.')
  })

  it('writes „de" before a count ending in 20–99 or 00 and not before 01–19', () => {
    const people = (value: number) => buyerProfile({ identity: { ...buyerProfile().identity, population: { year: 2025, value } } })
    expect(headSentence(people(3_553))).toContain('cu 3.553 de locuitori')
    expect(headSentence(people(21_016))).toContain('cu 21.016 locuitori')
  })

  it('writes a change as a signed, rounded percentage', () => {
    expect(changeText(36_404_737, 25_300_000)).toBe('+44%')
    expect(changeText(45, 50)).toBe('−10%')
    expect(changeText(1, 0)).toBeNull()
    expect(changeText(null, 1)).toBeNull()
  })
})

describe('what it buys', () => {
  it('names the leading category while it holds a fifth of the money and leads every bucket', () => {
    const profile = buyerProfile()
    // Under a half is the largest share, never „most".
    expect(whatLede(buyerDirectCategories(), 'direct', '2025', i18n)).toBe(
      'Categoria cu cei mai mulți bani ai achizițiilor directe din 2025: alte lucrări de construcții, cu 23%. Urmează proiectare și inginerie, cu 15%.',
    )
    expect(whatLede(profile.categories.contract, 'contract', '2025', i18n)).toBe(
      'Mai mult de jumătate din valoarea contractelor atribuite în 2025 (64%) a mers pe alte lucrări de construcții.',
    )
  })

  it('keeps an acronym whole mid-sentence, and says a whole share as all of it', () => {
    const it = { category: { key: 'it', label: { id: 'IT și telecomunicații', message: 'IT și telecomunicații' }, prefixes: ['72'] }, value: 40, count: 4, share: 0.4 }
    const roads = { ...buyerDirectCategories()[0]!, value: 60, share: 0.6 }
    expect(whatLede([it as never, { ...roads, share: 0.3, value: 30 }], 'direct', '2025', i18n)).toContain(': IT și telecomunicații, cu 40%.')
    expect(whatLede([{ ...roads, share: 1, value: 100 }], 'contract', '2025', i18n)).toBe('Toată valoarea contractelor atribuite în 2025 a mers pe alte lucrări de construcții.')
  })

  it('says nothing when no named category reaches a fifth', () => {
    const [first] = buyerDirectCategories()
    expect(whatLede([{ ...first!, share: 0.15 }], 'direct', '2025', i18n)).toBeNull()
  })
})

describe('who sells', () => {
  const rows = (...kinds: readonly ('company' | 'group')[]) =>
    kinds.map((kind, index) =>
      kind === 'group'
        ? { cui: 'natural_person', count: 40, value: 1_000_000, share: 0.1, displayKind: null, displayName: null }
        : { cui: String(30_000_000 + index), count: 5, value: 1_000_000, share: index === 0 ? 0.5 : 0.06, displayKind: 'company', displayName: `Firma ${index + 1} SRL` },
    )
  // The API's own shares (`top1Share`, `top5Share`), deliberately not the sum of the rows': the page says what is served.
  const SERVED = { top1: 0.5, top5: 0.7574 }
  const ranked = (...kinds: readonly ('company' | 'group')[]) => buyerProfile({ directSuppliers: { rankedBy: 'value', rows: rows(...kinds) }, directShares: SERVED })

  it('says the first supplier’s share and the first five’s as the API serves them, when no reserved group stands among them', () => {
    const profile = ranked('company', 'company', 'company', 'company', 'company', 'group')
    const concentration = concentrationOf(profile)
    expect(concentration).toMatchObject({ first: 0.5, leading: 0.7574 })
    expect(concentrationLede(profile, concentration)).toBe('Primul furnizor are 50% din valoarea achizițiilor directe cu furnizor cunoscut din 2025, primii cinci 76%. A cumpărat direct de la 72 de furnizori.')
    // The strip: the five at their served shares, and no „rest" figure the API does not serve.
    expect(concentration?.segments.map((segment) => segment.label)).toEqual(['Firma 1 SRL', 'Firma 2 SRL', 'Firma 3 SRL', 'Firma 4 SRL', 'Firma 5 SRL'])
    expect(concentration?.segments.map((segment) => segment.fraction)).toEqual([0.5, 0.06, 0.06, 0.06, 0.06])
  })

  it('says only the first supplier’s share when the reserved group stands among the first five: the API counts it as one bucket', () => {
    for (const profile of [ranked('company', 'company', 'company', 'group', 'company'), ranked('company', 'group', 'company', 'company', 'company')]) {
      expect(concentrationOf(profile)).toMatchObject({ first: 0.5, leading: null })
      expect(concentrationLede(profile, concentrationOf(profile))).toBe('Primul furnizor are 50% din valoarea achizițiilor directe cu furnizor cunoscut din 2025. A cumpărat direct de la 72 de furnizori.')
    }
    // The group is one part of the strip, named as the group: never a firm's name, never a link.
    expect(concentrationOf(ranked('company', 'company', 'company', 'group', 'company'))?.segments[3]).toMatchObject({ key: 'natural_person', label: 'Persoane fizice' })
  })

  it('says nothing of the shares the API did not serve', () => {
    const profile = buyerProfile({ directSuppliers: { rankedBy: 'value', rows: rows('company', 'company') }, directShares: null })
    expect(concentrationOf(profile)).toMatchObject({ first: null, leading: null })
    expect(concentrationLede(profile, concentrationOf(profile))).toBe('A cumpărat direct de la 72 de furnizori.')
  })

  it('writes a small first share as the strip does, to a tenth of a percent', () => {
    const base = buyerProfile()
    const profile = buyerProfile({ directSuppliers: { rankedBy: 'value', rows: base.directSuppliers!.rows.map((row, index) => ({ ...row, share: index === 0 ? 0.098 : 0.05 })) }, directShares: { top1: 0.098, top5: 0.3 } })
    expect(concentrationLede(profile, concentrationOf(profile))).toMatch(/^Primul furnizor are 9,8% /u)
  })

  it('says no „first supplier" when the reserved group leads the ranking: a group is many suppliers', () => {
    const profile = ranked('group', 'company', 'company', 'company', 'company')
    const concentration = concentrationOf(profile)
    expect(concentration).toMatchObject({ first: null, leading: null })
    expect(concentrationLede(profile, concentration)).toBe('A cumpărat direct de la 72 de furnizori.')
    expect(concentrationLede(profile, concentration)).not.toMatch(/Primul|primii/u)
  })

  it('says nothing about shares when the server ranked by count, or served no ranking', () => {
    const profile = buyerProfile()
    expect(concentrationOf(buyerProfile({ directSuppliers: { ...profile.directSuppliers!, rankedBy: 'count' } }))).toBeNull()
    // No ranking read at all (D6 enforced, the release off): no sentence about one.
    expect(concentrationOf(buyerProfile({ directSuppliers: null }))).toBeNull()
    expect(concentrationLede(profile, null)).toBeNull()
  })

  it('names one steady seller, and counts them when they are many', () => {
    const profile = buyerProfile()
    expect(steadyLede(profile, profile.supplierYears, 2025)).toBe('Costalex Construct SRL i-a vândut aproape în fiecare an din 2019 încoace.')
    expect(steadyLede(profile, profile.supplierYears.slice(1), 2025)).toBeNull()
  })
})

describe('where, when and how', () => {
  it("gives the home county's share, and the capital's past a tenth", () => {
    expect(whereLede(buyerProfile())).toBe(
      'Firmele din Ilfov, județul instituției, însumează 51% din valoarea achizițiilor directe. Firmele din București, 34%.',
    )
  })

  it('tells a trend of half or more since 2019, in each year’s lei, and a December that holds 15% of the year or more', () => {
    // 28,4 to 36,4 mil. lei is +28%, less than prices rose: no sentence.
    expect(yearsLede(buyerProfile())).toBeNull()
    const doubled = buyerProfile({ directYears: [{ year: 2019, value: 18_000_000, count: 200 }, { year: 2025, value: 36_404_737, count: 293 }] })
    expect(yearsLede(doubled)).toBe(
      'Între 2019 și 2025, achizițiile directe au crescut de la 18,0\u00a0mil.\u00a0lei la 36,4\u00a0mil.\u00a0lei pe an, în lei ai fiecărui an.',
    )
    expect(decemberLede(buyerProfile())).toBe('Decembrie a adus 16% din banii achizițiilor directe ale anului, de 1,9 ori cât o lună obișnuită; calculat de Transparenta.eu.')
    const flat = buyerProfile({ directMonths: buyerProfile().directMonths.map((month) => ({ ...month, value: 1_000_000 })) })
    expect(decemberLede(flat)).toBeNull()
  })

  it('says a year in progress bought only directly so far, not for the year', () => {
    const only = buyerProfile({ awards: { count: 0, valued: 0, value: null, suppliers: 0 }, frameworks: 0 })
    expect(balanceLede(only)).toBe('În 2025 a cumpărat doar direct, fără licitație: nicio procedură nu s-a încheiat cu un contract atribuit.')
    expect(balanceLede({ ...only, period: yearPeriod(2026, '2026-05') })).toBe(
      'Până în mai 2026 a cumpărat doar direct, fără licitație: nicio procedură nu s-a încheiat încă cu un contract atribuit.',
    )
  })

  it('reads the years to the last complete one from the year in progress: a part year is no year’s total', () => {
    const years = [
      { year: 2019, value: 18_000_000, count: 200 },
      { year: 2025, value: 36_404_737, count: 293 },
      { year: 2026, value: 2_600_000, count: 46 },
    ]
    expect(yearsLede(buyerProfile({ period: yearPeriod(2026, '2026-05'), directYears: years }))).toContain('au crescut de la 18,0')
    // Its months stop at the cutoff: no December to weigh.
    const part = buyerProfile({ period: yearPeriod(2026, '2026-05'), directMonths: buyerProfile().directMonths.map((month, index) => ({ ...month, month: `2026-${month.month.slice(5)}`, value: index < 5 ? 1_000_000 : null })) })
    expect(decemberLede(part)).toBeNull()
  })

  it('counts the awards negotiated without a notice, with the count grammar', () => {
    expect(procedureLede(buyerProfile())).toBe('Toate cele 12 contracte atribuite în 2025 au avut un anunț public.')
    const mixed = buyerProfile({
      procedures: [
        { key: 'Licitatie deschisa', count: 18 },
        { key: 'Negociere fara publicare prealabila', count: 3 },
      ],
    })
    expect(procedureLede(mixed)).toBe('3 din cele 21 de contracte atribuite în 2025 au fost negociate fără anunț prealabil.')
    expect(procedureLede(buyerProfile({ procedures: [] }))).toBeNull()
    // Awards with no procedure on record: never „all had a notice".
    expect(procedureLede(buyerProfile({ proceduresUnlisted: 6 }))).toBeNull()
    const one = buyerProfile({ procedures: [{ key: 'Licitatie deschisa', count: 11 }, { key: 'Negociere fara publicare prealabila', count: 1 }] })
    expect(procedureLede(one)).toBe('Un contract din cele 12 contracte atribuite în 2025 a fost negociat fără anunț prealabil.')
  })

  it('sets direct purchases beside contract awards without summing them', () => {
    expect(balanceLede(buyerProfile())).toBe('Cumpără mai ales direct: la fiecare contract atribuit, 24 de achiziții directe.')
    expect(balanceLede(buyerProfile({ awards: none, frameworks: 0 }))).toContain('a cumpărat doar direct')
    // Framework agreements signed: it did not buy only directly.
    expect(balanceLede(buyerProfile({ awards: none, frameworks: 2 }))).toBeNull()
    expect(balanceLede(buyerProfile({ direct: none }))).toBeNull()
  })

  it('says unread contract counts unavailable, never „only directly" or „none" (the API abstaining while legacy procurement is off)', () => {
    const unread = { count: null, valued: null, value: null, suppliers: null }
    expect(balanceLede(buyerProfile({ awards: unread, frameworks: null }))).toBeNull()
    expect(headSentence(buyerProfile({ awards: unread, frameworks: null }))).toBe(
      'Oraș din județul Ilfov, cu 22.660 de locuitori. În 2025 a făcut 293 de achiziții directe, de 36,4\u00a0mil.\u00a0lei fără TVA; contractele atribuite nu s-au putut citi acum.',
    )
    expect(headSentence(buyerProfile({ direct: none, awards: unread, frameworks: null }))).toContain(
      'În 2025 nu are achiziții directe publicate în SEAP; contractele atribuite nu s-au putut citi acum.',
    )
  })

  it('gives the county share from 1%', () => {
    expect(countyShareLede(buyerProfile({ countyShare: { county: 'IF', share: 0.065 } }))).toBe(
      'Instituția a făcut 6,5% din achizițiile directe ale tuturor cumpărătorilor publici din județul Ilfov în 2025, după valoare.',
    )
    expect(countyShareLede(buyerProfile({ countyShare: { county: 'IF', share: 0.004 } }))).toBeNull()
  })
})

describe('the last twelve months', () => {
  const recent = recentPeriod('2026-05')

  it('says them with their months in the head, and plainly elsewhere', () => {
    expect(headSentence(buyerProfile({ period: recent }))).toContain('În ultimele 12 luni (iunie 2025 – mai 2026) a făcut 293 de achiziții directe')
    expect(procedureLede(buyerProfile({ period: recent }))).toContain('atribuite în ultimele 12 luni')
  })

  it('weighs December in them, the year’s end they hold', () => {
    const window = ['2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05']
    const months = window.map((month) => ({ month, value: month === '2025-12' ? 6_000_000 : 1_000_000, count: 20 }))
    expect(decemberLede(buyerProfile({ period: recent, directMonths: months }))).toMatch(/^Decembrie a adus 35% din banii achizițiilor directe ale ultimelor 12 luni/)
  })

  it('says they bought only directly — not „so far": the twelve months are whole', () => {
    const only = buyerProfile({ period: recent, awards: { count: 0, valued: 0, value: null, suppliers: 0 }, frameworks: 0 })
    expect(balanceLede(only)).toBe('În ultimele 12 luni a cumpărat doar direct, fără licitație: nicio procedură nu s-a încheiat cu un contract atribuit.')
  })
})
