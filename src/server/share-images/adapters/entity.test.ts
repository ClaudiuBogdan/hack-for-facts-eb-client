import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EntityShareFilterContext } from '@/features/entities/seo/entity-share-seo'
import * as entityApi from '@/lib/api/entities'
import type { EntityShareSnapshotData } from '@/lib/api/entities'
import * as redesignApi from '@/lib/api/entities-redesign'
import { barOf } from '../templates/kit/share-bar'
import { entityShareModel, loadEntityCard, parseEntityShareFilterContext } from './entity'

const NB = '\u00a0'
const NOW = new Date('2026-12-03T08:00:00Z')

const CONTEXT: EntityShareFilterContext = {
  year: 2025,
  period: 'YEAR',
  normalization: 'total',
  currency: 'RON',
  inflationAdjusted: false,
  showPeriodGrowth: false,
}

const place = (uat: Partial<NonNullable<EntityShareSnapshotData['uat']>>) => ({ uat }) as Partial<EntityShareSnapshotData>
/** An invented town: figures here are made up, so the name is too. */
const TOWN: EntityShareSnapshotData = {
  cui: '12345678',
  name: 'ORAS EXEMPLU DE SUS',
  default_report_type: 'PRINCIPAL_AGGREGATED',
  entity_type: 'uat',
  is_uat: true,
  is_territorial_executive: true,
  latestCompleteYear: 2025,
  uat: { level: 'uat', kind: 'town', name: 'ORAȘ EXEMPLU DE SUS', siruta_code: 101, county_code: 'EX', county_name: 'EXEMPLU', population: 325_408 },
  totalExpenses: 2_347_672_937.67,
  notInflationAdjustedYear: null,
}
const trend = (points: Record<string, number>) => ({ expenseTrend: { data: Object.entries(points).map(([x, y]) => ({ x, y })) } }) as unknown as Partial<EntityShareSnapshotData>
/** An invented office, which is no place. */
const OFFICE: Partial<EntityShareSnapshotData> = { name: 'SERVICIUL PUBLIC EXEMPLU', is_uat: false, is_territorial_executive: false, totalExpenses: 500 }

type Chapters = Parameters<typeof entityShareModel>[0]['chapters']
const model = (entity: Partial<EntityShareSnapshotData> = {}, context: Partial<EntityShareFilterContext> = {}, locale: 'ro' | 'en' = 'ro', chapters: Chapters = []) =>
  entityShareModel({ entity: { ...TOWN, ...entity }, context: { ...CONTEXT, ...context }, chapters, locale, now: NOW })
const line = (entity: Partial<EntityShareSnapshotData>, context: Partial<EntityShareFilterContext> = {}, locale: 'ro' | 'en' = 'ro') => model(entity, context, locale)?.line

describe('the card\'s figure and line: the page\'s selected view, nothing more', () => {
  it('shows a full year in lei', () => {
    expect(model()).toEqual({
      complete: true,
      source: 'Ministerul Finanțelor',
      who: 'Primăria orașului · județul Exemplu',
      name: 'Exemplu de Sus',
      place: { level: 'locality', code: '101' },
      figure: '2,35',
      unit: 'miliarde de lei',
      line: 'cheltuiți în 2025',
      bar: null,
      columns: [],
    })
  })

  it('keeps per-resident values as read, labelled as such, never divided again', () => {
    const view = model({ totalExpenses: 7214.6 }, { normalization: 'per_capita' })
    expect([view?.figure, view?.unit, view?.line]).toEqual(['7.215', 'lei', 'cheltuiți pe locuitor în 2025'])
  })

  it('writes millions and billions out, in three digits, and less than a million in full', () => {
    const written = (totalExpenses: number, locale: 'ro' | 'en' = 'ro', currency: 'RON' | 'EUR' = 'RON') => {
      const view = model({ totalExpenses }, { currency }, locale)
      return `${view?.figure} ${view?.unit}`
    }
    expect(written(2_286_856_114)).toBe('2,29 miliarde de lei')
    expect(written(10_881_847_114)).toBe('10,9 miliarde de lei')
    expect(written(538_771_069)).toBe('539 de milioane de lei')
    expect(written(12_114_830)).toBe('12,1 milioane de lei')
    expect(written(2_304_000)).toBe('2,3 milioane de lei')
    expect(written(77_257.07)).toBe('77.257 lei')
    expect(written(7214.6)).toBe('7.215 lei')
    expect(written(0)).toBe('0 lei')
    // Rounding never leaves „1.000 milioane" nor „1.000.000 lei".
    expect(written(999_999.7)).toBe('1 milion de lei')
    expect(written(999_600_000)).toBe('1 miliard de lei')
    expect(written(999_400)).toBe('999.400 lei')
    // Less than a leu (per resident) is not nothing.
    expect(written(0.4)).toBe('0,4 lei')
    expect(written(2_286_856_114, 'en')).toBe('2.29 billion RON')
    expect(written(12_114_830, 'en')).toBe('12.1 million RON')
    expect(written(7214.6, 'en')).toBe('7,215 RON')
    expect(written(470_000_000, 'ro', 'EUR')).toBe('470 de milioane de EUR')
  })

  it('labels the euro views by their currency', () => {
    expect(model({}, { normalization: 'total_euro', currency: 'EUR' })?.line).toBe('cheltuiți în 2025')
    expect(model({ totalExpenses: 1450.2 }, { normalization: 'per_capita_euro', currency: 'EUR' })).toMatchObject({ figure: '1.450', unit: 'EUR', line: 'cheltuiți pe locuitor în 2025' })
  })

  it('says of a year that is not over, by the page\'s own rule, that the sum is so far', () => {
    expect(line({ latestCompleteYear: 2025 }, { year: 2026 })).toBe('cheltuiți în 2026, până acum')
    expect(line({ latestCompleteYear: 2025 }, { year: 2026 }, 'en')).toBe('spent in 2026, so far')
    // The dataset's year decides, not the calendar.
    expect(line({ latestCompleteYear: 2024 }, { year: 2025 })).toBe('cheltuiți în 2025, până acum')
    expect(line({ latestCompleteYear: null }, { year: 2026 })).toBe('cheltuiți în 2026, până acum')
  })

  it('names the months a year that is not over has figures for, of the report the page shows', () => {
    const months = (list: readonly number[], reportType: 'DETAILED' | 'PRINCIPAL_AGGREGATED' = 'PRINCIPAL_AGGREGATED', locale: 'ro' | 'en' = 'ro', year = 2026) =>
      entityShareModel({ entity: { ...TOWN, latestCompleteYear: 2025 }, context: { ...CONTEXT, year }, chapters: [], months: list.map((month) => ({ reportType, mainCreditorCui: '1', month })), locale, now: NOW })
    expect(months([1, 2, 3, 11])).toMatchObject({ line: 'cheltuiți în ianuarie–noiembrie 2026', shortLine: 'cheltuiți în ian.–nov. 2026' })
    expect(months([11, 5, 7])?.line).toBe('cheltuiți în mai–noiembrie 2026')
    expect(months([1])).toMatchObject({ line: 'cheltuiți în ianuarie 2026', shortLine: 'cheltuiți în ian. 2026' })
    expect(months([1, 11], 'PRINCIPAL_AGGREGATED', 'en')?.line).toBe('spent in January–November 2026')
    // Another report's months say nothing about this one; a year that is over needs none.
    expect(months([1, 11], 'DETAILED')).toMatchObject({ line: 'cheltuiți în 2026, până acum' })
    expect(months([1, 11], 'DETAILED')?.shortLine).toBeUndefined()
    expect(months([1, 11], 'PRINCIPAL_AGGREGATED', 'ro', 2025)?.line).toBe('cheltuiți în 2025')
  })

  it('names months and quarters in words', () => {
    expect(line({}, { period: 'MONTH', month: '03' })).toBe('cheltuiți în martie 2025')
    expect(line({}, { period: 'QUARTER', quarter: 'Q2' })).toBe('cheltuiți în trimestrul 2 din 2025')
    expect(line({}, { period: 'MONTH', month: '03' }, 'en')).toBe('spent in March 2025')
    expect(line({}, { period: 'QUARTER', quarter: 'Q2' }, 'en')).toBe('spent in Q2 2025')
  })

  it('names the prices of an inflation-adjusted view on a line of their own, but not for a year the price index does not reach yet', () => {
    const lines = (entity: Partial<EntityShareSnapshotData>, year: number, locale: 'ro' | 'en' = 'ro', period: object = {}) => {
      const view = model(entity, { inflationAdjusted: true, year, ...period }, locale)
      return [view?.line, ...(view?.notes ?? [])]
    }
    expect(lines({ cpiBaseYear: 2025 }, 2024)).toEqual(['cheltuiți în 2024', 'la prețurile din 2025'])
    expect(lines({ cpiBaseYear: 2025 }, 2024, 'en')).toEqual(['spent in 2024', 'in 2025 prices'])
    expect(lines({ notInflationAdjustedYear: 2025 }, 2025)).toEqual(['cheltuiți în 2025'])
    // Nor for a quarter of that year; one of an earlier year has them.
    const quarter = { period: 'QUARTER', quarter: 'Q1' }
    expect(lines({ cpiBaseYear: 2025, notInflationAdjustedYear: 2026 }, 2026, 'ro', quarter)).toEqual(['cheltuiți în trimestrul 1 din 2026'])
    expect(lines({ cpiBaseYear: 2025 }, 2024, 'ro', quarter)).toEqual(['cheltuiți în trimestrul 1 din 2024', 'la prețurile din 2025'])
  })

  it('says of a view that holds only a part of the money that it is a part, in the words of what is left out', () => {
    const notes = (own: EntityShareSnapshotData['entity_report_type'], shown: EntityShareSnapshotData['default_report_type'], context: Partial<EntityShareFilterContext> = {}, locale: 'ro' | 'en' = 'ro') =>
      model({ entity_report_type: own, default_report_type: shown, cpiBaseYear: 2025 }, context, locale)?.notes
    expect(notes('PRINCIPAL_AGGREGATED', 'PRINCIPAL_AGGREGATED')).toBeUndefined()
    expect(notes('DETAILED', 'DETAILED')).toBeUndefined()
    expect(notes(undefined, 'DETAILED')).toBeUndefined()
    expect(notes('PRINCIPAL_AGGREGATED', 'DETAILED')).toEqual(['fără instituțiile subordonate'])
    expect(notes('SECONDARY_AGGREGATED', 'DETAILED', {}, 'en')).toEqual(['without subordinate institutions'])
    expect(notes('DETAILED', 'DETAILED', { mainCreditorCui: '99' })).toEqual(['doar o parte: un singur finanțator'])
    expect(notes('DETAILED', 'DETAILED', { mainCreditorCui: '99' }, 'en')).toEqual(['one funder only'])
    expect(notes('PRINCIPAL_AGGREGATED', 'DETAILED', { mainCreditorCui: '99' })).toEqual(['un singur finanțator, fără subordonate'])
    expect(notes('PRINCIPAL_AGGREGATED', 'DETAILED', { inflationAdjusted: true, year: 2024 })).toEqual(['fără instituțiile subordonate', 'la prețurile din 2025'])
  })

  it('has no card for a part without figures, which says nothing of the institution, nor for a report that is neither its own nor of its own money alone', () => {
    const view = (own: EntityShareSnapshotData['entity_report_type'], shown: EntityShareSnapshotData['default_report_type'], totalExpenses: number | null, context: Partial<EntityShareFilterContext> = {}) =>
      model({ entity_report_type: own, default_report_type: shown, totalExpenses, expenseTrend: { data: [] } as never }, context)
    // The whole institution without figures is said to have none.
    expect(view('PRINCIPAL_AGGREGATED', 'PRINCIPAL_AGGREGATED', null)).toMatchObject({ figure: null, line: expect.stringContaining('Fără date') })
    expect(view('PRINCIPAL_AGGREGATED', 'DETAILED', null)).toBeNull()
    expect(view('DETAILED', 'DETAILED', null, { mainCreditorCui: '99' })).toBeNull()
    expect(view('DETAILED', 'DETAILED', null, { mainCreditorCui: '99', orLastYear: true })).toBeNull()
    for (const amount of [null, 5e9]) {
      expect(view('PRINCIPAL_AGGREGATED', 'SECONDARY_AGGREGATED', amount)).toBeNull()
      expect(view('DETAILED', 'PRINCIPAL_AGGREGATED', amount)).toBeNull()
      expect(view('DETAILED', 'SECONDARY_AGGREGATED', amount, { mainCreditorCui: '99' })).toBeNull()
    }
  })

  it('names the months of the funder the page shows', () => {
    const months = [{ reportType: 'PRINCIPAL_AGGREGATED', mainCreditorCui: '99', month: 1 }, { reportType: 'PRINCIPAL_AGGREGATED', mainCreditorCui: '99', month: 3 }, { reportType: 'PRINCIPAL_AGGREGATED', mainCreditorCui: '7', month: 11 }] as const
    const said = (mainCreditorCui?: string) => entityShareModel({ entity: TOWN, context: { ...CONTEXT, year: 2026, ...(mainCreditorCui ? { mainCreditorCui } : {}) }, chapters: [], months, locale: 'ro', now: NOW })?.line
    expect(said('99')).toBe('cheltuiți în ianuarie–martie 2026')
    expect(said()).toBe('cheltuiți în ianuarie–noiembrie 2026')
  })

  it('takes a quarter of the running year for whole only when its three months are reported', () => {
    const quarter = (name: string, months: readonly number[], now = NOW, latestCompleteYear: number | null = 2025) => {
      const view = entityShareModel({
        entity: { ...TOWN, ...OFFICE, latestCompleteYear, ...trend({ '2026-Q2': 700, '2026-Q3': 600, [`2026-${name}`]: 500 }) }, context: { ...CONTEXT, year: 2026, period: 'QUARTER', quarter: name }, chapters: [],
        months: months.map((month) => ({ reportType: 'PRINCIPAL_AGGREGATED' as const, mainCreditorCui: null, month })), locale: 'ro', now,
      })
      return [view?.line, view?.shortLine, view?.columns[view.columns.length - 1]?.unfinished]
    }
    const all = [1, 2, 3, 4, 5, 6, 7, 8, 9]
    expect(quarter('Q4', [...all, 10, 11])).toEqual(['cheltuiți în octombrie–noiembrie 2026', 'cheltuiți în oct.–nov. 2026', 'oct.–nov. 2026'])
    expect(quarter('Q3', [...all, 10, 11])).toEqual(['cheltuiți în trimestrul 3 din 2026', undefined, undefined])
    expect(quarter('Q4', [...all, 10, 11, 12])).toEqual(['cheltuiți în trimestrul 4 din 2026', undefined, undefined])
    // The months are not known: by the calendar, with the time the last month's report takes.
    expect(quarter('Q4', [])).toEqual(['cheltuiți în trimestrul 4 din 2026, până acum', 'cheltuiți în T4 2026, până acum', 'T4 2026, până acum'])
    expect(quarter('Q3', [])).toEqual(['cheltuiți în trimestrul 3 din 2026', undefined, undefined])
    expect(quarter('Q3', [], new Date('2026-10-20T08:00:00Z'))[0]).toBe('cheltuiți în trimestrul 3 din 2026, până acum')
    // A year that is over.
    expect(quarter('Q4', [], new Date('2027-03-01T08:00:00Z'), 2026)[0]).toBe('cheltuiți în trimestrul 4 din 2026')
  })

  it('does not say of a negative amount that it was spent', () => {
    const view = model({ totalExpenses: -1_200_000 }, { period: 'MONTH', month: '12' })
    expect([view?.figure, view?.unit, view?.line]).toEqual(['−1,2', 'milioane de lei', 'cheltuieli în decembrie 2025'])
  })

  it('says that a period the address asks for has no figures instead of showing another', () => {
    const view = model({ totalExpenses: null, ...trend({ 2023: 5_000_000 }) }, { period: 'MONTH', month: '12' })
    expect([view?.figure, view?.unit, view?.line]).toEqual([null, '', 'Fără date despre cheltuieli în decembrie 2025'])
    expect(line({ totalExpenses: null }, { normalization: 'per_capita' })).toBe('Fără date despre cheltuieli pe locuitor în 2025')
    expect(line({ totalExpenses: null }, {}, 'en')).toBe('No spending data for 2025')
  })

  it('shows the last year with figures when the address names none and its year is empty', () => {
    const closed = { totalExpenses: null, ...trend({ 2021: 4_000_000, 2023: 5_000_000 }) }
    expect(model(closed, { orLastYear: true })).toMatchObject({ figure: '5', unit: 'milioane de lei', line: 'cheltuiți în 2023, ultimul an cu date' })
    expect(line(closed, { orLastYear: true }, 'en')).toBe('spent in 2023, the last year with data')
    // The year itself, when it has figures; no period, when no year has any.
    expect(line(trend({ 2023: 5 }), { orLastYear: true })).toBe('cheltuiți în 2025')
    expect(line({ totalExpenses: null }, { orLastYear: true })).toBe('Fără date despre cheltuieli')
  })

  it('has no card for a share of GDP, which the page itself redirects to totals, nor without a name', () => {
    expect(model({}, { normalization: 'percent_gdp' })).toBeNull()
    expect(model({ ...OFFICE, name: '  ' })).toBeNull()
    for (const name of ['12345678', 'EX****U', '\u200b', '2000']) expect(model({ ...OFFICE, name }), name).toBeNull()
    expect(model({ ...OFFICE, name: 'SERVICIUL\u200b EXEMPLU' })?.name).toBe('Serviciul Exemplu')
  })
})

describe('who the card is about', () => {
  const names = (entity: Partial<EntityShareSnapshotData>, locale: 'ro' | 'en' = 'ro') => {
    const view = model(entity, {}, locale)
    return [view?.who, view?.name, view?.place && `${view.place.level} ${view.place.code}`]
  }
  const SOTANGA = place({ level: 'uat', kind: 'commune', name: 'ȘOTÂNGA', siruta_code: 68271, county_code: 'DB', county_name: 'DÂMBOVIȚA' })
  const SECTOR = place({ level: 'locality', kind: 'sector', name: 'SECTORUL 3', siruta_code: 179169, county_code: 'B', county_name: 'MUNICIPIUL BUCUREȘTI' })

  it('says whose money it is, and the county of those that share their names', () => {
    expect(names(SOTANGA)).toEqual(['Primăria comunei · județul Dâmbovița', 'Șotânga', 'locality 68271'])
    expect(names(place({ level: 'uat', kind: 'municipality', name: 'MUNICIPIUL CLUJ-NAPOCA', siruta_code: 54975, county_code: 'CJ', county_name: 'CLUJ' }))).toEqual(['Primăria municipiului', 'Cluj-Napoca', 'locality 54975'])
    expect(names(SECTOR)).toEqual(['Primăria, București', 'Sectorul 3', 'locality 179169'])
    // A county has no SIRUTA code of its own: the API's „CJ" is no number.
    expect(names(place({ level: 'county', kind: 'county', name: 'JUDETUL DÂMBOVIȚA', siruta_code: Number.NaN, county_code: 'DB', county_name: 'DÂMBOVIȚA' }))).toEqual(['Consiliul Județean', 'Dâmbovița', 'county DB'])
  })

  it('says it in English when asked', () => {
    expect(names(SOTANGA, 'en')).toEqual(['Commune hall · Dâmbovița County', 'Șotânga', 'locality 68271'])
    expect(names(place({ level: 'uat', kind: 'municipality', name: 'MUNICIPIUL BUCUREȘTI', siruta_code: 179132, county_code: 'B', county_name: 'MUNICIPIUL BUCUREȘTI' }), 'en')).toEqual(['City hall', 'Bucharest', 'locality 179132'])
    expect(names(SECTOR, 'en')).toEqual(['Sector hall, Bucharest', 'Sector 3', 'locality 179169'])
    expect(names(place({ level: 'county', kind: 'county', name: 'JUDETUL CLUJ', siruta_code: Number.NaN, county_code: 'CJ', county_name: 'CLUJ' }), 'en')).toEqual(['County council', 'Cluj', 'county CJ'])
  })

  it('says where any other institution is, and writes its name as the page does', () => {
    const office = (uat: Partial<NonNullable<EntityShareSnapshotData['uat']>> | null, more: Partial<EntityShareSnapshotData> = {}, locale: 'ro' | 'en' = 'ro') => names({ ...OFFICE, uat, ...more } as Partial<EntityShareSnapshotData>, locale)
    const commune = { level: 'uat', kind: 'commune', name: 'VALU LUI TRAIAN', county_name: 'CONSTANȚA' }
    expect(office(commune, { name: 'GRADINITA CU PROGRAM NORMAL SI DE LIMBI' })).toEqual(['Valu lui Traian, județul Constanța', 'Gradinita cu Program Normal si de Limbi', undefined])
    expect(office(commune, {}, 'en')[0]).toBe('Valu lui Traian, Constanța County')
    expect(office({ level: 'uat', kind: 'municipality', name: 'MUNICIPIUL CLUJ-NAPOCA', county_name: 'CLUJ' })[0]).toBe('Cluj-Napoca')
    expect(office({ level: 'locality', kind: 'sector', name: 'SECTORUL 1', county_name: 'MUNICIPIUL BUCUREȘTI' })[0]).toBe('București, sectorul 1')
    expect(office({ level: 'locality', kind: 'sector', name: 'SECTORUL 1', county_name: 'MUNICIPIUL BUCUREȘTI' }, {}, 'en')[0]).toBe('Bucharest, sector 1')
    expect(office({ level: 'county', kind: 'county', name: 'JUDETUL CLUJ', county_name: 'CLUJ' })[0]).toBe('Județul Cluj')
    expect(office({ level: 'county', kind: 'county', name: 'JUDETUL CLUJ', county_name: 'CLUJ' }, {}, 'en')[0]).toBe('Cluj County')
    expect(office(null)[0]).toBeUndefined()
  })

  it('says of a central institution what it is, and of a ministry whether the sum holds the institutions under it', () => {
    // It belongs to the country, not to the sector its office stands in.
    const SECTOR_1 = { level: 'locality', kind: 'sector', name: 'SECTORUL 1', county_name: 'MUNICIPIUL BUCUREȘTI' }
    const central = (name: string, report: 'PRINCIPAL_AGGREGATED' | 'SECONDARY_AGGREGATED' | 'DETAILED' = 'PRINCIPAL_AGGREGATED', locale: 'ro' | 'en' = 'ro') =>
      names({ ...OFFICE, name, uat: SECTOR_1, entity_type: 'central_authority', default_report_type: report } as Partial<EntityShareSnapshotData>, locale)[0]
    expect(central('MINISTERUL SANATATII')).toBe('Minister, cu instituțiile subordonate')
    expect(central('Ministerul Apararii Nationale', 'PRINCIPAL_AGGREGATED', 'en')).toBe('Ministry, with subordinate institutions')
    expect(central('MINISTERUL SANATATII', 'DETAILED')).toBe('Minister')
    expect(central('AGENTIA NATIONALA DE INTEGRITATE')).toBe('Agenție')
    expect(central('AGENTIA NATIONALA DE ADMINISTRARE FISCALA', 'SECONDARY_AGGREGATED', 'en')).toBe('Agency')
    // The prosecutors' offices are no ministry, and an account of the state's is no institution.
    expect(central('MINISTERUL PUBLIC - PARCHETUL DE PE LANGA TRIBUNALUL MARAMURES', 'DETAILED')).toBe('Instituție publică')
    expect(central('Ministerul Finantelor - actiuni generale')).toBeUndefined()
  })

  it('takes a town hall from the old answer without the flag, too', () => {
    expect(names({ ...OFFICE, is_territorial_executive: undefined, is_uat: true })[1]).toBe('Exemplu de Sus')
  })

  it('marks a name the source cut at a hundred letters as cut', () => {
    const name = 'CENTRUL EXEMPLU PENTRU ACCES FACIL LA SERVICII PUBLICE PENTRU POPULATIA COMUNEI EXEMPLU SI LOC INVEC'
    expect(name).toHaveLength(100)
    expect(model({ ...OFFICE, name })?.name).toBe('Centrul Exemplu pentru Acces Facil la Servicii Publice pentru Populatia Comunei Exemplu si Loc…')
    // Nor does the ellipsis follow a small word.
    expect(model({ ...OFFICE, name: 'CONSILIUL LOCAL EXEMPLU SERVICIUL PUBLIC DE ALIMENTARE CU APA SI DE CANALIZARE AL COMUNEI DE SUS SI AL' })?.name).toBe('Consiliul Local Exemplu Serviciul Public de Alimentare cu Apa si de Canalizare al Comunei de Sus…')
  })
})

describe('the bar: what the money went to', () => {
  const bar = (amounts: Record<string, number>, entity: Partial<EntityShareSnapshotData> = {}, locale: 'ro' | 'en' = 'ro', context: Partial<EntityShareFilterContext> = {}) => {
    const chapters = Object.entries(amounts).map(([chapter, amount]) => ({ chapter: chapter === 'null' ? null : chapter, amount }))
    const totalExpenses = chapters.reduce((sum, { amount }) => sum + amount, 0)
    return model({ totalExpenses, ...entity }, context, locale, chapters)?.bar
  }

  it('names the three largest chapters, each also by a shorter word if it has one, and the rest', () => {
    expect(bar({ '84': 275, '65': 195, '51': 180, '70': 175, '68': 175 })).toEqual({
      named: [{ share: expect.closeTo(27.5), name: 'transport' }, { share: expect.closeTo(19.5), name: 'educație' }, { share: expect.closeTo(18), name: 'administrație', long: true }],
      rest: { share: expect.closeTo(35), name: 'restul' },
    })
    expect(bar({ '84': 275, '65': 195, '51': 530 }, {}, 'en')).toEqual({ named: [{ share: expect.closeTo(53), name: 'administration', short: 'admin', long: true }, { share: expect.closeTo(27.5), name: 'transport' }, { share: expect.closeTo(19.5), name: 'education', short: 'schools' }], rest: { share: expect.closeTo(0), name: 'the rest' } })
  })

  it('has one name for a chapter on every card; only one of them may shorten', () => {
    expect(bar({ '70': 600, '65': 400 })?.named).toEqual([{ share: 60, name: 'locuințe și utilități', short: 'utilități' }, { share: 40, name: 'educație' }])
    expect(bar({ '68': 600, '67': 300, '74': 100 })?.named.map(({ name }) => name)).toEqual(['social', 'cultură', 'mediu'])
  })

  it('names a chapter in English from the same share on as in Romanian, within two percent, but for the one whose word has no shorter one', () => {
    const chapters = ['51', '53', '54', '55', '60', '61', '65', '66', '67', '68', '70', '74', '80', '81', '83', '84']
    /** The least share, in tenths of a percent, at which a chapter keeps its name beside a larger one. */
    const least = (chapter: string, locale: 'ro' | 'en') => {
      for (let share = 80; share < 400; share += 1) {
        // What is left lies in chapters without a name, each smaller than this one.
        const others = Object.fromEntries(Array.from({ length: Math.floor((500 - share) / 70) }, (_, index) => [`x${index}`, 70]))
        const whole = bar({ [chapter === '84' ? '65' : '84']: 500, [chapter]: share, ...others, y: (500 - share) % 70 }, {}, locale)
        if (whole && (barOf(whole)?.parts.length ?? 0) === 2) return share
      }
      return Infinity
    }
    expect(chapters.filter((chapter) => least(chapter, 'en') > least(chapter, 'ro') + 20)).toEqual(['74'])
  })

  it('has none for a single chapter, also when the others round to nothing', () => {
    expect(bar({ '65': 700 })).toBeNull()
    expect(bar({ '65': 99_999, '68': 1 })).toBeNull()
    expect(bar({ '65': 700, '68': 300 })).toMatchObject({ named: [{ share: 70 }, { share: 30 }], rest: { share: 0 } })
  })

  it('puts a chapter without a short name into the rest', () => {
    expect(bar({ '84': 500, '99': 300, '65': 200 })).toMatchObject({ named: [{ share: 50, name: 'transport' }], rest: { share: 50 } })
    expect(bar({ null: 600, '65': 400 })).toBeNull()
  })

  it('has none where its shares would be untrue', () => {
    expect(bar({})).toBeNull()
    // A correction larger than what is left: the named two would be more than all of it.
    expect(bar({ '84': 600, '65': 500, '70': -200 })).toBeNull()
    expect(bar({ '84': 600, '65': 300, '70': 100, '51': 50, '74': -50 })?.named).toHaveLength(3)
    // Chapters of another sum than the figure above them.
    expect(bar({ '84': 600, '65': 400 }, { totalExpenses: 5000 })).toBeNull()
    expect(bar({ '84': 600, '65': 400 }, { totalExpenses: -5000 })).toBeNull()
  })

  it('shows the same shares per resident and in euros, whose sums are others', () => {
    for (const context of [{ normalization: 'per_capita' }, { currency: 'EUR' }, { inflationAdjusted: true }] as const) {
      expect(bar({ '84': 600, '65': 400 }, { totalExpenses: 5 }, 'ro', context)?.named.map(({ share }) => share), JSON.stringify(context)).toEqual([60, 40])
    }
  })
})

describe('the columns: the periods up to the page\'s own', () => {
  const columns = (points: Record<string, number>, entity: Partial<EntityShareSnapshotData> = {}, context: Partial<EntityShareFilterContext> = {}, locale: 'ro' | 'en' = 'ro') =>
    model({ ...OFFICE, ...trend(points), ...entity }, context, locale)?.columns

  it('has five years at most, the page\'s year last, each with its amount', () => {
    expect(columns({ 2019: 1, 2020: 2, 2021: 300_000, 2022: 1_250_000, 2023: 4, 2024: 450, 2025: 500 })).toEqual([
      // The currency stands on the first amount only, and all in one unit: in millions 4 lei would read as nothing.
      { label: '2021', value: 300_000, amount: `300.000${NB}lei` },
      { label: '2022', value: 1_250_000, amount: '1.250.000' },
      { label: '2023', value: 4, amount: '4' },
      { label: '2024', value: 450, amount: '450' },
      { label: '2025', value: 500, amount: '500' },
    ])
  })

  it('marks the year that is not over', () => {
    expect(columns({ 2025: 700, 2026: 500 }, {}, { year: 2026 })?.map(({ label, unfinished }) => [label, unfinished])).toEqual([['2025', undefined], ['2026', '2026, până acum']])
    expect(columns({ 2025: 7_000_000, 2026: 5_000_000 }, { totalExpenses: 5_000_000 }, { year: 2026 }, 'en')?.map(({ amount }) => amount)).toEqual([`7.00${NB}m${NB}RON`, `5.00${NB}m`])
  })

  it('writes the amount above them and its own column alike', () => {
    const both = (own: number, before: number) => {
      const view = model({ ...OFFICE, ...trend({ 2024: before, 2025: own }), totalExpenses: own })
      return [view?.figure, view?.unit, view?.columns[1]?.amount.replace(NB, ' ')]
    }
    expect(both(6_045_100_000, 13_800_000_000)).toEqual(['6,05', 'miliarde de lei', '6,05 mld.'])
    expect(both(9_080_000, 10_900_000)).toEqual(['9,08', 'milioane de lei', '9,08 mil.'])
    // In another unit it is the amount above, rounded once more.
    expect(both(984_600_000, 3_850_000_000)).toEqual(['985', 'de milioane de lei', '0,99 mld.'])
  })

  it('begins with the first year that has figures and keeps a later gap', () => {
    expect(columns({ 2022: 400, 2024: 450, 2025: 500 })?.map(({ label, amount }) => [label, amount.replace(NB, ' ')])).toEqual([['2022', '400 lei'], ['2023', 'fără date'], ['2024', '450'], ['2025', '500']])
  })

  it('shows the years before one without figures', () => {
    expect(columns({ 2022: 400, 2023: 450 }, { totalExpenses: null })?.map(({ value }) => value)).toEqual([400, 450, null, null])
    // An address without a period: the five years up to the last one with figures, whatever lies after it.
    expect(columns({ 2018: 1, 2019: 2, 2020: 3 }, { totalExpenses: null }, { orLastYear: true })?.map(({ label, value }) => [label, value])).toEqual([['2018', 1], ['2019', 2], ['2020', 3]])
    // A year without figures is not one „so far".
    expect(columns({ 2024: 400, 2025: 450 }, { totalExpenses: null }, { year: 2026 })?.[2]).toEqual({ label: '2026', value: null, amount: 'fără date' })
  })

  it('counts months and quarters across the turn of the year', () => {
    expect(columns({ '2024-11': 1, '2024-12': 2, '2025-01': 3, '2025-02': 500 }, {}, { period: 'MONTH', month: '02' })?.map(({ label }) => label)).toEqual(['nov. 2024', 'dec. 2024', 'ian. 2025', 'feb. 2025'])
    expect(columns({ '2024-Q3': 1, '2024-Q4': 2, '2025-Q1': 500 }, {}, { period: 'QUARTER', quarter: 'Q1' })?.map(({ label }) => label)).toEqual(['T3 2024', 'T4 2024', 'T1 2025'])
    expect(columns({ '2024-Q4': 2, '2025-Q1': 500 }, {}, { period: 'QUARTER', quarter: 'Q1' }, 'en')?.map(({ label }) => label)).toEqual(['Q4 2024', 'Q1 2025'])
  })

  it('has none where they would say little or contradict the figure', () => {
    expect(columns({ 2025: 500 })).toEqual([])
    expect(columns({})).toEqual([])
    expect(columns({ 2024: 0, 2025: 0 }, { totalExpenses: 0 })).toEqual([])
    expect(columns({ 2024: 450, 2025: 999 })).toEqual([])
    // Columns stand on zero: a negative amount has none.
    expect(columns({ 2024: -450, 2025: 500 })).toEqual([])
    // Real prices before, nominal ones in the page's year.
    expect(columns({ 2024: 450, 2025: 500 }, { notInflationAdjustedYear: 2025 }, { inflationAdjusted: true })).toEqual([])
    // A place has its bar.
    expect(model(trend({ 2024: 1, 2025: 2_347_672_937.67 }))?.columns).toEqual([])
  })
})

describe('the reads', () => {
  afterEach(() => vi.restoreAllMocks())
  const load = (query: string, signal = AbortSignal.timeout(5000)) => loadEntityCard({ params: { cui: '12345678', context: parseEntityShareFilterContext(new URLSearchParams(query)) }, locale: 'ro', signal })

  it('does not draw a different report than the one the page requested', async () => {
    const snapshot = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({ ...TOWN, default_report_type: 'PRINCIPAL_AGGREGATED' })
    const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter')
    expect(await load('year=2025&report_type=DETAILED&main_creditor_cui=99')).toBeNull()
    expect(snapshot.mock.calls[0]?.[0]).toMatchObject({ reportType: 'DETAILED', mainCreditorCui: '99' })
    expect(chapters).not.toHaveBeenCalled()
  })

  it('asks for the five periods in amounts, also on a growth view, and for a place\'s chapters in the headline\'s own scope', async () => {
    const snapshot = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({ ...TOWN, totalExpenses: 1000, default_report_type: 'DETAILED' })
    const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [{ chapter: '84', amount: 600 }, { chapter: '65', amount: 400 }], months: [] })
    const card = await load('year=2025&period=QUARTER&quarter=Q1&show_period_growth=true&main_creditor_cui=99')
    expect(snapshot.mock.calls[0]?.[0]).toMatchObject({
      reportPeriod: { type: 'QUARTER', selection: { interval: { start: '2025-Q1', end: '2025-Q1' } } },
      trendPeriod: { type: 'QUARTER', selection: { interval: { start: '2024-Q1', end: '2025-Q1' } } },
      show_period_growth: false,
    })
    expect(chapters.mock.calls[0]?.[0]).toEqual({ cui: '12345678', reportPeriod: { type: 'QUARTER', selection: { interval: { start: '2025-Q1', end: '2025-Q1' } } }, reportType: 'DETAILED', mainCreditorCui: '99', withMonths: false })
    expect(card).toMatchObject({ complete: true, bar: { named: [{ share: 60 }, { share: 40 }] } })
  })

  it('reads no chapters for an institution that is no place, nor where nothing was spent', async () => {
    const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter')
    vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValueOnce({ ...TOWN, ...OFFICE }).mockResolvedValueOnce({ ...TOWN, totalExpenses: null }).mockResolvedValueOnce({ ...TOWN, totalExpenses: 0 })
    for (let i = 0; i < 3; i += 1) expect((await load('year=2025'))?.complete).toBe(true)
    expect(chapters).not.toHaveBeenCalled()
  })

  it('reads the months of an office beside its figures, never after them, and does without them when they are late', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
    try {
      const order: string[] = []
      const snapshot = (governs: boolean) => async (_: unknown, options?: { readSource?: (key: readonly unknown[], load: () => Promise<unknown>) => Promise<unknown> }) => {
        await options?.readSource?.(['entityBudgetMetadata'], async () => ({ entity: { reference: { isTerritorialExecutive: governs }, budget: { latestCompleteYear: 2025 } } }))
        order.push('figures')
        return { ...TOWN, ...(governs ? {} : OFFICE), default_report_type: 'DETAILED' as const, totalExpenses: 500 }
      }
      const main = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockImplementation(snapshot(false) as never)
      const months = vi.spyOn(redesignApi, 'fetchReportedMonths').mockImplementation(async () => {
        order.push('months')
        return [{ reportType: 'DETAILED', mainCreditorCui: null, month: 1 }, { reportType: 'DETAILED', mainCreditorCui: null, month: 11 }]
      })
      expect(await load('year=2026')).toMatchObject({ complete: true, line: 'cheltuiți în ianuarie–noiembrie 2026' })
      expect(order).toEqual(['months', 'figures'])
      months.mockImplementation(() => new Promise(() => {}))
      const started = performance.now()
      expect(await load('year=2026')).toMatchObject({ complete: true, line: 'cheltuiți în 2026, până acum' })
      expect(performance.now() - started).toBeGreaterThan(280)
      expect(performance.now() - started).toBeLessThan(700)
      months.mockRejectedValue(new Error('no answer'))
      expect(await load('year=2026')).toMatchObject({ complete: true, line: 'cheltuiți în 2026, până acum' })
      // A quarter of the running year asks for them too, a single month does not.
      months.mockReset().mockResolvedValue([{ reportType: 'DETAILED', mainCreditorCui: null, month: 10 }])
      expect(await load('year=2026&period=QUARTER&quarter=Q4')).toMatchObject({ line: 'cheltuiți în octombrie 2026' })
      months.mockClear()
      await load('year=2026&period=MONTH&month=10')
      expect(months).not.toHaveBeenCalled()
      // A year that is over, and a place, whose months come with its chapters, are not asked for.
      months.mockClear()
      await load('year=2025')
      main.mockImplementation(snapshot(true) as never)
      const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [{ chapter: '84', amount: 500 }], months: [{ reportType: 'DETAILED', mainCreditorCui: null, month: 10 }, { reportType: 'DETAILED', mainCreditorCui: null, month: 1 }] })
      expect(await load('year=2026')).toMatchObject({ line: 'cheltuiți în ianuarie–octombrie 2026' })
      expect(chapters.mock.calls[0]?.[0].withMonths).toBe(true)
      expect(months).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('draws the place without its bar when the chapters cannot be read, as a card nobody keeps', async () => {
    vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({ ...TOWN, totalExpenses: 1000 })
    vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockRejectedValue(new Error('no answer'))
    expect(await load('year=2025')).toMatchObject({ complete: false, name: 'Exemplu de Sus', bar: null })
  })

  it('reads all years when it may have to go back to the last one with figures, and that year\'s chapters', async () => {
    const snapshot = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValue({ ...TOWN, totalExpenses: null, ...trend({ 2023: 1000 }) })
    const chapters = vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [{ chapter: '84', amount: 600 }, { chapter: '65', amount: 400 }], months: [] })
    expect(await load('year=2026&period=YEAR&latest=1')).toMatchObject({ figure: '1.000', line: 'cheltuiți în 2023, ultimul an cu date', bar: { named: [{ share: 60 }, { share: 40 }] } })
    expect(snapshot.mock.calls[0]?.[0].trendPeriod).toEqual({ type: 'YEAR', selection: { interval: { start: '2016', end: '2026' } } })
    expect(chapters.mock.calls[0]?.[0].reportPeriod).toEqual({ type: 'YEAR', selection: { interval: { start: '2023', end: '2023' } } })
  })

  it('keeps no picture of a place whose shape cannot be read, says so once without a name, and spares the others', async () => {
    vi.resetModules()
    const [assets, adapter, api, chapters] = await Promise.all([import('../assets'), import('./entity'), import('@/lib/api/entities'), import('@/lib/api/entities-redesign')])
    vi.spyOn(assets, 'readPublicAsset').mockRejectedValue(new Error('no such file'))
    vi.spyOn(chapters, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [], months: [] })
    const said = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    const snapshot = vi.spyOn(api, 'getEntityShareSnapshot').mockResolvedValue({ ...TOWN, totalExpenses: 1000 })
    const read = () => adapter.loadEntityCard({ params: { cui: '12345678', context: adapter.parseEntityShareFilterContext(new URLSearchParams('year=2025')) }, locale: 'ro', signal: AbortSignal.timeout(5000) })
    expect([(await read())?.complete, (await read())?.complete]).toEqual([false, false])
    expect(said.mock.calls).toEqual([[`${JSON.stringify({ event: 'transparenta.share-image.places-unreadable' })}\n`]])
    snapshot.mockResolvedValue({ ...TOWN, ...OFFICE })
    expect((await read())?.complete).toBe(true)
  })

  it('fails when prices are asked for and their base year was not read, and says no sentence of it', async () => {
    const read = vi.spyOn(entityApi, 'getEntityShareSnapshot')
    vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [], months: [] })
    const adjusted = 'year=2026&inflation_adjusted=true&latest=1'
    // The snapshot of a late price index: no figures for the year past it, and no year of prices.
    read.mockResolvedValue({ ...TOWN, totalExpenses: null, cpiBaseYear: null, ...trend({ 2025: 5_000_000 }) })
    await expect(load(adjusted)).rejects.toThrow('price index')
    await expect(load('year=2024&inflation_adjusted=true')).rejects.toThrow('price index')
    expect(await load('year=2025&latest=1')).not.toBeNull()
    read.mockResolvedValue({ ...TOWN, totalExpenses: 1000, cpiBaseYear: 2025, notInflationAdjustedYear: 2026, ...trend({ 2025: 5_000_000 }) })
    expect(await load(adjusted)).toMatchObject({ figure: '1.000' })
    // An institution without any budget has no figures in any prices.
    read.mockResolvedValue({ ...TOWN, totalExpenses: null, cpiBaseYear: null, expenseTrend: null })
    expect(await load(adjusted)).toMatchObject({ figure: null, line: 'Fără date despre cheltuieli' })
  })

  it('waits for the chapters and the months only as long as the whole card has time', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0)
    const read = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockImplementation(async () => ({ ...TOWN, totalExpenses: 1000 }))
    vi.spyOn(redesignApi, 'fetchSpendingByChapter').mockResolvedValue({ chapters: [], months: [] })
    const signal = new AbortController().signal
    await load('year=2025', signal)
    expect(timeout).toHaveBeenLastCalledWith(1500)
    read.mockImplementation(async () => { clock.mockReturnValue(2000); return { ...TOWN, totalExpenses: 1000 } })
    clock.mockReturnValue(0)
    await load('year=2025', signal)
    expect(timeout).toHaveBeenLastCalledWith(700)
    read.mockImplementation(async () => { clock.mockReturnValue(3000); return { ...TOWN, totalExpenses: 1000 } })
    clock.mockReturnValue(0)
    await load('year=2025', signal)
    expect(timeout).toHaveBeenLastCalledWith(0)
  })

  it('has no card for a code that is no institution, and lets a failed read fail', async () => {
    const snapshot = vi.spyOn(entityApi, 'getEntityShareSnapshot').mockResolvedValueOnce(null)
    expect(await load('year=2025')).toBeNull()
    snapshot.mockRejectedValueOnce(new Error('no answer'))
    await expect(load('year=2025')).rejects.toThrow('no answer')
  })
})
