// The analytics query's contract with its address: every question and drill survives the round trip, an address it cannot read is said, never widened, and periods compare like with like.
import { describe, expect, it, onTestFinished } from 'vitest'
import { serveForTest, whileServed } from './analytics-served.fixture'
import { QUESTIONS } from './analytics-questions'
import {
  AXES,
  AXIS_ORDER,
  POPULATIONS,
  bucketsBetween,
  clippedBucket,
  drilled,
  linkSearchOf,
  queryOf,
  recordsViewOf,
  recordsViewSearch,
  resolvePeriod,
  dropsFilters,
  searchOf,
  unreadParams,
  withoutRecordsView,
  withCategory,
  withTitle,
  type GroupBy,
  type PopulationId,
  type Query, repaired } from './analytics-model'

const SAMPLE_KEYS: Record<string, string> = { cumparator: '4305857', furnizor: '14399840', cpv: '45000000', loc: 'CJ', loc_firma: 'B', procedura: 'Licitatie deschisa' }

function roundTrip(query: Query): Query {
  return queryOf(searchOf(query))
}

describe('analytics URL round trip', () => {
  for (const question of QUESTIONS) {
    it(`keeps ${question.id}`, () => {
      expect(roundTrip(question.query)).toEqual(question.query)
    })
  }
  it('keeps every drill from every population and axis', () => {
    for (const tip of Object.keys(POPULATIONS) as PopulationId[]) {
      for (const axisId of AXIS_ORDER) {
        const axis = AXES[axisId]
        if (!axis.populations.includes(tip)) continue
        const group: GroupBy = { axis: axisId, level: axis.levels[0]!.id }
        const start = queryOf({ tip })
        const key = axisId === 'loc' || axisId === 'loc_firma' ? 'Centru' : (SAMPLE_KEYS[axisId] ?? 'x')
        const next = drilled({ ...start, dupa: group }, group, axisId === 'cpv' ? '45000000' : key)
        expect(roundTrip(next)).toEqual(next)
      }
    }
  })
})

describe('another population’s count', () => {
  it('is a wider question’s when that population cannot take one of the filters', () => {
    // A buyer place: the contract tabs refuse it for now (PROC-003), so their counts would answer a wider question.
    const place = queryOf({ cpv: '45', judet: 'SB' })
    expect(dropsFilters(place, 'contracte')).toBe(true)
    expect(dropsFilters(place, 'acorduri')).toBe(true)
    expect(dropsFilters(queryOf({ cpv: '45' }), 'contracte')).toBe(false)
    // As it works once the API serves them again: a procedure has no direct purchases; a place every population takes.
    whileServed(['loc', 'procedura'], () => {
      const procedure = queryOf({ tip: 'contracte', cpv: '45', procedura: 'Licitatie deschisa' })
      expect(dropsFilters(procedure, 'directe')).toBe(true)
      expect(dropsFilters(procedure, 'acorduri')).toBe(false)
      expect(dropsFilters(queryOf({ cpv: '45', judet: 'SB' }), 'contracte')).toBe(false)
    })
  })

  it('is a wider question’s when another population would drop the title words or the value range', () => {
    whileServed(['titlu'], () => expect(dropsFilters(queryOf({ tip: 'contracte', titlu: 'laptop' }), 'directe')).toBe(true))
    expect(dropsFilters(queryOf({ valoare: '1000..' }), 'contracte')).toBe(true)
    expect(dropsFilters(queryOf({ valoare: '1000..' }), 'directe')).toBe(false)
  })
})

describe('a category picked, a step up its path, none', () => {
  it('takes a grouping the reader did not choose with it: what is inside first', () => {
    const code = queryOf({ cpv: '33600000' })
    expect(code.dupa).toEqual({ axis: 'furnizor', level: 'cui' })
    expect(withCategory(code, '33').dupa).toEqual({ axis: 'cpv', level: 'grup' })
    expect(withCategory(code, '336').dupa).toEqual({ axis: 'cpv', level: 'clasa' })
    expect(withCategory(queryOf({}), '45').dupa).toEqual({ axis: 'cpv', level: 'grup' })
    expect(withCategory(queryOf({ cpv: '45' }), null)).toEqual(queryOf({}))
  })

  it('leaves a grouping the reader chose where it is', () => {
    const chosen = queryOf({ cpv: '33600000', dupa: 'institutie' })
    expect(withCategory(chosen, '33').dupa).toEqual({ axis: 'cumparator', level: 'cui' })
    expect(searchOf(withCategory(chosen, '33'))).toMatchObject({ cpv: '33', dupa: 'institutie' })
  })
})

describe('analytics URL it cannot read', () => {
  it('ignores keys the prototype holds', () => {
    expect(queryOf({ dupa: 'constructor' }).dupa).toEqual(queryOf({}).dupa)
    expect(queryOf({ tip: 'constructor' }).tip).toBe('directe')
    expect(unreadParams({ dupa: 'constructor', tip: '__proto__' }).map((item) => item.param)).toEqual(['tip', 'dupa'])
  })
  it('reads the forms readers paste', () => {
    expect(queryOf({ cumparator: 'RO4305857' }).filters.cumparator).toEqual({ level: 'cui', values: ['4305857'] })
    expect(queryOf({ cpv: '45000000-7' }).filters.cpv).toEqual({ level: 'cod', values: ['45000000'] })
    expect(queryOf({ judet: 'cj' }).filters.loc).toEqual({ level: 'judet', values: ['CJ'] })
  })
  it.each(['1000..oops', 'oops..100', '5', '1..5..9', '..', '2..1', 'Infinity..5', '3..1e999'])('drops the entire unread range %s', (valoare) => {
    const query = queryOf({ valoare, judet: 'CJ' })
    expect(query.valoare).toBeNull()
    expect(searchOf(query)).toMatchObject({ judet: 'CJ' })
    expect(searchOf(query).valoare).toBeUndefined()
    expect(unreadParams({ valoare })).toEqual([{ param: 'valoare', value: valoare }])
  })
  it.each(['0..', '..100', '12.5..12.5', '0..1000'])('keeps the readable range %s', (valoare) => {
    expect(searchOf(queryOf({ valoare })).valoare).toBe(valoare)
    expect(unreadParams({ valoare })).toEqual([])
  })
  it.each(['2024-01..2024-04..2024-05', '2024-01..2024-04..'])('refuses extra months in %s', (perioada) => {
    expect(queryOf({ perioada }).period).toEqual({ kind: 'recent' })
    expect(unreadParams({ perioada })).toEqual([{ param: 'perioada', value: perioada }])
    expect(queryOf({ perioada: '2024-01..2024-04' }).period).toEqual({ kind: 'months', from: '2024-01', to: '2024-04' })
  })
  it.each([
    ['cpv', '45,33'],
    ['cpv', '45000000-7,33000000-0'],
    ['judet', 'CJ,BV'],
    ['localitate', '54975,x'],
  ])('reads none of two values where a filter takes one: %s=%s', (param, value) => {
    const search = { perioada: '2024', [param]: value }
    expect(queryOf(search).filters).toEqual({})
    expect(unreadParams(search)).toEqual([{ param, value }])
    // The address keeps what it came with, so the page can say it.
    expect(linkSearchOf(search)).toEqual({ perioada: 2024, [param]: value })
  })
  it('reads a party’s first code, as before', () => {
    expect(queryOf({ cumparator: '4305857,RO', furnizor: '14837428,4270740' }).filters).toEqual({ cumparator: { level: 'cui', values: ['4305857'] }, furnizor: { level: 'cui', values: ['14837428'] } })
    expect(unreadParams({ cumparator: '4305857,RO', furnizor: '14837428,4270740' })).toEqual([])
  })
  it('still reads one value with an empty one beside it', () => {
    expect(queryOf({ cpv: '45,' }).filters.cpv).toEqual({ level: 'diviziune', values: ['45'] })
    expect(unreadParams({ cpv: '45,' })).toEqual([])
  })
  it('says what it dropped', () => {
    expect(unreadParams({ cumparator: 'abc', titlu: 'ab', procedura: 'Licitatie deschisa', perioada: '9999', valoare: 'x..y' }).map((item) => item.param)).toEqual(['perioada', 'cumparator', 'procedura', 'titlu', 'valoare'])
    // The contract tabs refuse a buyer place and a procedure for now (PROC-003), a firm's place on every tab (PROC-002): said unread.
    expect(unreadParams({ tip: 'contracte', procedura: 'Licitatie deschisa', judet: 'CJ', perioada: '2025' }).map((item) => item.param)).toEqual(['judet', 'procedura'])
    expect(unreadParams({ tip: 'contracte', titlu: 'laptop', valoare: '1000..' }).map((item) => item.param)).toEqual(['titlu', 'valoare'])
    expect(unreadParams({ judet_firma: 'CJ' }).map((item) => item.param)).toEqual(['judet_firma'])
    expect(unreadParams({ tip: 'contracte', localitate_firma: '54975' }).map((item) => item.param)).toEqual(['localitate_firma'])
    whileServed(['loc', 'procedura'], () => expect(unreadParams({ tip: 'contracte', procedura: 'Licitatie deschisa', judet: 'CJ', perioada: '2025' })).toEqual([]))
  })
})

describe('analytics periods', () => {
  it('compares the same months a whole number of years before', () => {
    expect(resolvePeriod({ kind: 'year', year: 2026 }, '2026-05').previous).toEqual({ from: '2025-01', to: '2025-05' })
    expect(resolvePeriod({ kind: 'recent' }, '2026-05').previous).toEqual({ from: '2024-06', to: '2025-05' })
    expect(resolvePeriod({ kind: 'months', from: '2023-01', to: '2026-12' }, '2026-05').previous).toEqual({ from: '2019-01', to: '2022-05' })
  })
  it('answers a period after the data with the last twelve months, said', () => {
    const period = resolvePeriod({ kind: 'year', year: 2030 }, '2026-05')
    expect(period).toMatchObject({ from: '2025-06', to: '2026-05', replaced: true })
  })
  it('opens a bucket of the chart with the months it shows, no more', () => {
    const query = { ...queryOf({}), dupa: { axis: 'timp', bucket: 'year' } } as Query
    const opened = (group: GroupBy, key: string, period: Parameters<typeof resolvePeriod>[0]) => drilled({ ...query, period }, group, key, resolvePeriod(period, '2026-10')).period
    const [years, quarters] = [{ axis: 'timp', bucket: 'year' }, { axis: 'timp', bucket: 'quarter' }] as const
    const span = { kind: 'months', from: '2024-06', to: '2025-05' } as const
    expect(opened(years, '2024', span)).toEqual({ kind: 'months', from: '2024-06', to: '2024-12' })
    expect(opened(years, '2025', span)).toEqual({ kind: 'months', from: '2025-01', to: '2025-05' })
    expect(opened(quarters, '2024-Q2', span)).toEqual({ kind: 'months', from: '2024-06', to: '2024-06' })
    // A year the period holds whole, and the one that ends where the data does, open as the year.
    const long = { kind: 'months', from: '2018-01', to: '2026-12' } as const
    expect(opened(years, '2025', long)).toEqual({ kind: 'year', year: 2025 })
    expect(opened(years, '2026', long)).toEqual({ kind: 'year', year: 2026 })
    // An end the reader set stays, also where it is the data's last month.
    const october = { kind: 'months', from: '2026-10', to: '2026-10' } as const
    expect(opened(years, '2026', october)).toEqual(october)
    expect(opened(quarters, '2026-Q4', october)).toEqual(october)
    // The last twelve months end where the data does: their last year opens as the year.
    expect(opened(years, '2026', { kind: 'recent' })).toEqual({ kind: 'year', year: 2026 })
  })
  it('fills every bucket and says which the window cuts', () => {
    expect(bucketsBetween('2025-06', '2026-05', 'quarter')).toEqual(['2025-Q2', '2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2'])
    expect(bucketsBetween('2025-11', '2026-02', 'month')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(clippedBucket('2025', { from: '2025-06', to: '2026-05' })).toEqual({ from: '2025-06', to: null })
    expect(clippedBucket('2026', { from: '2025-06', to: '2026-05' })).toEqual({ from: null, to: '2026-05' })
    expect(clippedBucket('2025-Q3', { from: '2025-06', to: '2026-05' })).toBeNull()
  })
})

describe('analytics records', () => {
  it('reads and writes the records as a group-by', () => {
    const query = queryOf({ dupa: 'inregistrari' })
    expect(query.dupa).toEqual({ axis: 'inregistrari' })
    expect(searchOf(query).dupa).toBe('inregistrari')
    expect(roundTrip(query)).toEqual(query)
  })
  it('opens a title search on its records (once the API serves it again: PROC-003)', () => {
    whileServed(['titlu'], () => {
      expect(queryOf({ tip: 'contracte', titlu: 'laptop' }).dupa).toEqual({ axis: 'inregistrari' })
      expect(searchOf(queryOf({ tip: 'contracte', titlu: 'laptop' })).dupa).toBeUndefined()
    })
    // Refused now: dropped, never a wider answer under the title.
    expect(queryOf({ tip: 'contracte', titlu: 'laptop' }).titlu).toBeNull()
  })
  it('has no title search for direct purchases: their titles are withheld (D6), the address’s is said unread', () => {
    expect(queryOf({ titlu: 'laptop' }).titlu).toBeNull()
    expect(unreadParams({ titlu: 'laptop' }).map((item) => item.param)).toContain('titlu')
    expect(repaired({ ...queryOf({ tip: 'contracte', titlu: 'laptop' }), tip: 'directe' }).titlu).toBeNull()
  })
  it('lets an unchosen group-by follow the title, and keeps a chosen one', () => {
    const restore = serveForTest(['titlu'])
    onTestFinished(restore)
    const fresh = queryOf({ tip: 'contracte' })
    expect(withTitle(fresh, 'laptop').dupa).toEqual({ axis: 'inregistrari' })
    expect(withTitle(withTitle(fresh, 'laptop'), null).dupa).toEqual(fresh.dupa)
    const chosen = queryOf({ tip: 'contracte', dupa: 'firma' })
    expect(withTitle(chosen, 'laptop').dupa).toEqual({ axis: 'furnizor', level: 'cui' })
  })
  it('holds the list’s order and page in the address, defaults left out', () => {
    const contracts = queryOf({ tip: 'contracte', dupa: 'inregistrari' })
    expect(recordsViewOf({}, contracts)).toEqual({ sort: 'value_desc', page: 1 })
    expect(recordsViewOf({ ordine: 'data', pagina: '2' }, contracts)).toEqual({ sort: 'date_desc', page: 2 })
    expect(recordsViewSearch({ sort: 'date_desc', page: 2 }, contracts)).toEqual({ ordine: 'data', pagina: 2 })
    expect(recordsViewSearch({ sort: 'value_desc', page: 1 }, contracts)).toEqual({})
    // Past the API's 10,000th row there is no page to read.
    expect(recordsViewOf({ pagina: '999' }, contracts).page).toBe(400)
    // A framework has no value to order by: newest first, whatever the address says.
    const frameworks = queryOf({ tip: 'acorduri', dupa: 'inregistrari' })
    expect(recordsViewOf({ ordine: 'valoare' }, frameworks)).toEqual({ sort: 'date_desc', page: 1 })
    expect(recordsViewSearch({ sort: 'date_desc', page: 1 }, frameworks)).toEqual({})
  })
  it('says a list key it cannot read, or one without the list, and drops both on a new question', () => {
    expect(unreadParams({ dupa: 'inregistrari', ordine: 'data', pagina: '3' })).toEqual([])
    expect(unreadParams({ dupa: 'inregistrari', ordine: 'pret', pagina: '0' }).map((item) => item.param)).toEqual(['ordine', 'pagina'])
    expect(unreadParams({ pagina: '2' }).map((item) => item.param)).toEqual(['pagina'])
    expect(recordsViewOf({ ordine: 'pret', pagina: 'x' }, queryOf({}))).toEqual({ sort: 'value_desc', page: 1 })
    expect(withoutRecordsView({ dupa: 'inregistrari', ordine: 'data', pagina: 2, lang: 'en' })).toEqual({ dupa: 'inregistrari', lang: 'en' })
  })
})

describe('comparableFromOf', () => {
  it('takes the contract populations’ first year from the API’s floor, their fallback while it is unknown', async () => {
    const { comparableFromOf } = await import('./analytics-model')
    expect(comparableFromOf(POPULATIONS.directe, '2021-01-01')).toBe(2018)
    expect(comparableFromOf(POPULATIONS.contracte, '2018-01-01')).toBe(2018)
    expect(comparableFromOf(POPULATIONS.acorduri, '2018-01-01')).toBe(2018)
    // A floor inside a year: that year is partial, the next is the first whole one.
    expect(comparableFromOf(POPULATIONS.contracte, '2018-07-01')).toBe(2019)
    expect(comparableFromOf(POPULATIONS.contracte, null)).toBe(2021)
    expect(comparableFromOf(POPULATIONS.contracte, undefined)).toBe(2021)
  })
})
