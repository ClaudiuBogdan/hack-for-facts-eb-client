import { describe, expect, it } from 'vitest'
import type { AwardMark } from './award-marks'
import {
  buyerCodeOf,
  canReadPairs,
  canReadYear,
  descriptionOf,
  euFunding,
  hasBoughtText,
  institutionYear,
  isOnlyRecord,
  isRankable,
  offersYear,
  onlyLot,
  pairOf,
  readableWinners,
  splitTitle,
} from './contract-award-context'

const mark = (id: string, amount: number | null): AwardMark => ({ id, day: '2025-05-14', amount, title: id })
const authority = { kind: 'company', name: 'Orașul Exemplu', code: '4364446', authority: true } as const
const company = { kind: 'company', name: 'Firma Exemplu SRL', code: '1234567' } as const

describe('the institution’s year', () => {
  it('ranks by value, among the records with an amount', () => {
    expect(institutionYear({ id: 'b', year: 2025, marks: { total: 3, rows: [mark('b', 20), mark('a', 50), mark('c', null)] } }).rank).toBe(2)
  })

  it('has no place for an award that is not among the ones read', () => {
    expect(institutionYear({ id: 'b', year: 2025, marks: { total: 1260, rows: [mark('a', 50)] } }).rank).toBeNull()
  })

  it('never ranks an award under review, or with no amount in lei', () => {
    expect(isRankable({ amountLei: 10, underReview: false })).toBe(true)
    expect(isRankable({ amountLei: 10, underReview: true })).toBe(false)
    expect(isRankable({ amountLei: null, underReview: false })).toBe(false)
  })

  it('is read only for an authority and a dated award', () => {
    expect(canReadYear({ buyer: authority, awardDay: '2025-05-14' })).toBe(true)
    expect(canReadYear({ buyer: authority, awardDay: null })).toBe(false)
    expect(buyerCodeOf({ buyer: { kind: 'masked', name: 'M*** I***', code: '30111299', authority: false } })).toBeNull()
    expect(buyerCodeOf({ buyer: null })).toBeNull()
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

describe('the institution and a firm', () => {
  const winners = [
    { order: 1, shown: company, disclosed: true },
    { order: 2, shown: company, disclosed: false },
    { order: 3, shown: company, disclosed: null },
    { order: 4, shown: { kind: 'withheld' as const }, disclosed: null },
  ]

  it('is read only for a winner whose supplier page is shown, and an authority', () => {
    expect(readableWinners({ winners }).map(({ winner }) => winner.order)).toEqual([1])
    const awardDay = '2025-05-14'
    expect(canReadPairs({ buyer: authority, winners, awardDay })).toBe(true)
    expect(canReadPairs({ buyer: authority, winners: winners.slice(1), awardDay })).toBe(false)
    expect(canReadPairs({ buyer: null, winners, awardDay })).toBe(false)
    // The years hold no undated award: this one would be missing from its own firm's count.
    expect(canReadPairs({ buyer: authority, winners, awardDay: null })).toBe(false)
  })

  const series = (points: Record<string, number>, answered = true) => ({ answered, points: Object.entries(points).map(([bucket, value]) => ({ bucket, value })) })
  const span = { from: 2023, to: 2025 }

  it('takes the frameworks out of the contracts', () => {
    const pair = pairOf({ all: series({ 2024: 5 }), frameworks: series({ 2024: 2 }), direct: series({ 2025: 3 }), directLei: series({ 2025: 1500.5 }), ...span })!
    expect(pair).toMatchObject({ contracts: 3, frameworks: 2, direct: 3, directLei: 1500.5 })
    expect(pair.years.map((year) => year.year)).toEqual([2023, 2024, 2025])
  })

  it('is unknown, never empty, when the API does not answer for a count', () => {
    expect(pairOf({ all: series({}, false), frameworks: series({}), direct: series({}), directLei: series({}), ...span })).toBeNull()
  })

  it('says a lone record only when there is exactly one, and no value as unknown', () => {
    const none = { frameworks: series({}), direct: series({}), directLei: series({}), ...span }
    const one = pairOf({ all: series({ 2025: 1 }), ...none })!
    expect(isOnlyRecord(one)).toBe(true)
    expect(one.directLei).toBeNull()
    expect(isOnlyRecord(pairOf({ all: series({}), ...none })!)).toBe(false)
  })
})

describe('the notice', () => {
  it('says „no European money” only when every lot says so', () => {
    const lots = (...values: (boolean | null)[]) => ({ lots: values.map((euFunded) => ({ euFunded })) }) as never
    expect(euFunding(lots(true, true))).toEqual({ kind: 'all' })
    expect(euFunding(lots(true, false, null))).toEqual({ kind: 'some', funded: 1, lots: 3 })
    expect(euFunding(lots(false, false))).toEqual({ kind: 'none' })
    expect(euFunding(lots(false, null))).toBeNull()
    expect(euFunding(lots())).toBeNull()
  })

  it('takes SEAP’s implicit lot for the contract itself', () => {
    const lot = (title: string | null, cancelled = false) => ({ title, cancelled }) as never
    expect(onlyLot({ lots: [lot('Lot implicit')] })).not.toBeNull()
    expect(onlyLot({ lots: [lot('Reactivi')] })).toBeNull()
    expect(onlyLot({ lots: [lot('Lot implicit', true)] })).toBeNull()
    expect(onlyLot({ lots: [lot(null), lot(null)] })).toBeNull()
  })

  it('does not repeat a description that only says the title, nor a contract’s one lot without words', () => {
    const award = (description: string | null, lots: unknown[] = []) => ({ title: 'DIVERSE MEDICAMENTE', description, lots }) as never
    expect(descriptionOf(award('Diverse  medicamente '))).toBeNull()
    expect(descriptionOf(award('Diverse medicamente, 13 loturi'))).toBe('Diverse medicamente, 13 loturi')
    expect(hasBoughtText(award('Diverse medicamente', [{ title: 'Lot implicit', description: null }]))).toBe(false)
    expect(hasBoughtText(award(null, [{ title: 'Reactivi', description: null }]))).toBe(true)
  })

  it('never cuts a title at a dash or a colon: a route, a period and the object after „obiectivul de investiții” stay whole', () => {
    expect(
      splitTitle(
        'Proiectarea și execuția Autostrăzii Brașov – Târgu Mureș – Cluj – Oradea, Secțiunea 3B: Mihăiești – Suplacu de Barcău, Subsecțiunea 3B3: Poarta Sălajului – Zalău',
      ).main,
    ).toBe('Proiectarea și execuția Autostrăzii Brașov – Târgu Mureș – Cluj – Oradea')
    expect(splitTitle('Proiectare si Executie Autostrada Târgu Mureș – Târgu Neamț, Sectiunea II Miercurea Nirajului – Leghin km 22+000 – km 181+195').main).toBe(
      'Proiectare si Executie Autostrada Târgu Mureș – Târgu Neamț',
    )
    for (const whole of [
      'Servicii de consultanță în vederea elaborării Strategiei de dezvoltare și promovare multianuală a turismului în Municipiul Sibiu pentru perioada 2025 – 2035',
      'Execuția lucrărilor la obiectivul de investiții: „Pod peste râul Someșul Mic pe strada Giuseppe Garibaldi (Pod Garibaldi) și pod provizoriu”',
    ])
      expect(splitTitle(whole)).toEqual({ main: whole, rest: null })
  })

  it('cuts a long title at its first comma, never a short one', () => {
    const long = 'Proiectarea și execuția autostrăzii dintre două orașe, secțiunea a doua: de la nodul rutier de nord până la nodul rutier de sud'
    expect(splitTitle(long)).toEqual({
      main: 'Proiectarea și execuția autostrăzii dintre două orașe',
      rest: 'secțiunea a doua: de la nodul rutier de nord până la nodul rutier de sud',
    })
    expect(splitTitle('Reparații de străzi, trotuare')).toEqual({ main: 'Reparații de străzi, trotuare', rest: null })
    expect(splitTitle('a'.repeat(200)).rest).toBeNull()
  })

  it('never cuts inside a quotation, however its marks are written', () => {
    const start = 'Execuția lucrărilor din proiectul educațional al orașului – '
    for (const [open, close] of [['„', '”'], ['“', '”'], ['„', '“'], ['"', '"'], ['«', '»']]) {
      const quoted = `${start}${open}construirea, modernizarea și dotarea creșei${close}`
      expect(splitTitle(`${quoted}, etapa a doua a investiției din oraș`)).toEqual({ main: quoted, rest: 'etapa a doua a investiției din oraș' })
      expect(splitTitle(`${start}${open}construirea, modernizarea și dotarea creșei, cu toate utilitățile și cu amenajarea curții${close}`).rest).toBeNull()
    }
    // An inch sign is a mark without its pair: no cut can be trusted.
    expect(splitTitle('Achiziție de monitoare de 24" pentru proiectul „Dotarea, modernizarea și digitalizarea unităților de învățământ”, etapa a doua').rest).toBeNull()
  })
})
