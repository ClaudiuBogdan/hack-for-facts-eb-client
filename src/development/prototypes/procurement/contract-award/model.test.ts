import { describe, expect, it } from 'vitest'
import type { AwardRow } from '../shared/award-rows'
import { euFunding, frameworkRoom, institutionYear, isOnlyRecord, isRankable, noticeRecords, offersYear, onlyLot, pairOf, readableWinners, splitTitle } from './model'

const row = (id: string, amount: number | null, over: Partial<AwardRow> = {}): AwardRow => ({ id, day: '2025-05-14', amount, kind: 'ordinary', title: id, cpvCode: null, noticeNo: 'N1', winners: [], buyer: null, counted: true, ...over })

describe('the institution’s year', () => {
  it('ranks by value, among the records with an amount', () => {
    expect(institutionYear({ id: 'b', year: 2025, marks: { total: 3, rows: [row('b', 20), row('a', 50), row('c', null)] } }).rank).toBe(2)
  })

  it('has no place for an award that is not among the ones read', () => {
    expect(institutionYear({ id: 'b', year: 2025, marks: { total: 1260, rows: [row('a', 50)] } }).rank).toBeNull()
  })

  it('never ranks an award under review, or with no amount in lei', () => {
    expect(isRankable({ amountLei: 10, underReview: false })).toBe(true)
    expect(isRankable({ amountLei: 10, underReview: true })).toBe(false)
    expect(isRankable({ amountLei: null, underReview: false })).toBe(false)
  })
})

describe('offers', () => {
  const rows = [1, 1, 3, 4, 12, 2, null].map((offers) => ({ kind: 'ordinary', offers }))
  const year = { rows, total: rows.length, kind: 'ordinary' }

  it('counts the ordinary contracts whose number is published, ten and more together', () => {
    const offers = offersYear(year)!
    expect(offers).toMatchObject({ known: 6, single: 2 })
    expect(offers.columns[offers.columns.length - 1]).toEqual({ offers: 10, contracts: 1 })
  })

  it('says nothing for a year read in part, a call-off or a handful of contracts', () => {
    expect(offersYear({ ...year, total: 90 })).toBeNull()
    expect(offersYear({ ...year, kind: 'call_off' })).toBeNull()
    expect(offersYear({ ...year, rows: rows.slice(0, 3), total: 3 })).toBeNull()
  })
})

describe('a notice’s records', () => {
  const framework = row('framework', 500, { kind: 'framework_agreement', counted: false })
  const late = row('late', 30, { kind: 'call_off', day: '2026-03-01' })
  const early = row('early', 20, { kind: 'call_off', day: '2025-08-01' })

  it('adds the orders once each, and never a ceiling or a record under review', () => {
    const notice = noticeRecords([late, framework, early, row('review', 70, { kind: 'call_off', counted: false })])!
    expect(notice).toMatchObject({ total: 4, countedLei: 50, frameworks: [{ id: 'framework' }], uncounted: [{ id: 'review' }] })
    expect(notice.counted.map((entry) => entry.id)).toEqual(['early', 'late'])
    expect(noticeRecords([late])).toBeNull()
  })

  it('draws orders inside a ceiling only when the notice holds nothing else', () => {
    expect(frameworkRoom(noticeRecords([framework, late, early])!)).toMatchObject({ ceiling: 500 })
    expect(frameworkRoom(noticeRecords([framework, late, row('ordinary', 5)])!)).toBeNull()
    expect(frameworkRoom(noticeRecords([framework, { ...framework, id: 'second' }, late])!)).toBeNull()
    expect(frameworkRoom(noticeRecords([framework, { ...late, amount: 900 }])!)).toBeNull()
  })
})

it('reads dealings only for a winner whose supplier page is shown', () => {
  const company = { kind: 'company', name: 'Firma Exemplu SRL', code: '1234567' } as const
  const winners = [
    { order: 1, shown: company, disclosed: true },
    { order: 2, shown: company, disclosed: false },
    { order: 3, shown: company, disclosed: null },
    { order: 4, shown: { kind: 'withheld' as const }, disclosed: null },
  ]
  expect(readableWinners({ winners }).map(({ winner }) => winner.order)).toEqual([1])
})

describe('a pair', () => {
  const series = (points: Record<string, string>, answerability = 'served') => ({ answerability, points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })) })
  const span = { from: 2023, to: 2025 }

  it('takes the frameworks out of the contracts', () => {
    const pair = pairOf({ all: series({ 2024: '5' }), frameworks: series({ 2024: '2' }), direct: series({ 2025: '3' }), directLei: series({ 2025: '1500.5' }), ...span })!
    expect(pair).toMatchObject({ contracts: 3, frameworks: 2, direct: 3, directLei: 1500.5 })
    expect(pair.years.map((year) => year.year)).toEqual([2023, 2024, 2025])
  })

  it('is unknown, never empty, when the API withholds a count', () => {
    expect(pairOf({ all: series({}, 'abstained'), frameworks: series({}), direct: series({}), directLei: series({}), ...span })).toBeNull()
  })

  it('says a lone record only when there is exactly one, and no value as unknown', () => {
    const one = pairOf({ all: series({ 2025: '1' }), frameworks: series({}), direct: series({}), directLei: series({}), ...span })!
    expect(isOnlyRecord(one)).toBe(true)
    expect(one.directLei).toBeNull()
    expect(isOnlyRecord(pairOf({ all: series({}), frameworks: series({}), direct: series({}), directLei: series({}), ...span })!)).toBe(false)
  })
})

it('says „no European money” only when every lot says so', () => {
  const lots = (...values: (boolean | null)[]) => ({ lots: values.map((euFunded) => ({ euFunded })) }) as never
  expect(euFunding(lots(true, true))).toEqual({ kind: 'all' })
  expect(euFunding(lots(true, false, null))).toEqual({ kind: 'some', funded: 1, lots: 3 })
  expect(euFunding(lots(false, false))).toEqual({ kind: 'none' })
  expect(euFunding(lots(false, null))).toBeNull()
  expect(euFunding(lots())).toBeNull()
})

it('takes SEAP’s implicit lot for the contract itself', () => {
  const lot = (title: string | null) => ({ title }) as never
  expect(onlyLot({ lots: [lot('Lot implicit')] })).not.toBeNull()
  expect(onlyLot({ lots: [lot('Reactivi')] })).toBeNull()
  expect(onlyLot({ lots: [lot(null), lot(null)] })).toBeNull()
})

it('cuts a long title at its first pause, never a short one', () => {
  const long = 'Proiectarea și execuția autostrăzii dintre două orașe, secțiunea a doua: de la nodul rutier de nord până la nodul rutier de sud'
  expect(splitTitle(long)).toEqual({ main: 'Proiectarea și execuția autostrăzii dintre două orașe', rest: 'secțiunea a doua: de la nodul rutier de nord până la nodul rutier de sud' })
  expect(splitTitle('Reparații de străzi, trotuare')).toEqual({ main: 'Reparații de străzi, trotuare', rest: null })
  expect(splitTitle('a'.repeat(200)).rest).toBeNull()
})
