import { describe, expect, it } from 'vitest'
import {
  DEFAULT_QUESTION2,
  actsOutside,
  chartRead2,
  csvOf,
  fullestYear,
  pick,
  readQuestion2,
  searchOfQuestion2,
  sentenceOf,
  yearBars,
} from './analytics2.model'

describe('the redesigned analysis question', () => {
  it('reads an address the production page wrote as that page does', () => {
    const q = readQuestion2({ vedere: 'emitent', tip: 'lege', an: '2015-2024', populatie: 'stoc', ordine: 'citari' })
    expect(q.vedere).toBe('emitent')
    expect(q.familii).toBe(false)
    expect(q.tip).toEqual(['lege'])
    expect(q.an).toEqual({ from: 2015, to: 2024 })
    expect(q.populatie).toBe('stoc')
    expect(q.ordine).toBe('citari')
  })

  it('reads the families level and the acts tab, and a lens the layer does not serve as the default', () => {
    expect(readQuestion2({ vedere: 'familie' })).toMatchObject({ vedere: 'emitent', familii: true })
    expect(readQuestion2({ vedere: 'acte' }).vedere).toBe('acte')
    expect(readQuestion2({ vedere: 'tema' }).vedere).toBe('felul')
    expect(readQuestion2({ vedere: 'domeniu' }).vedere).toBe('felul')
  })

  it('writes only what differs from the default, and reads back what it wrote', () => {
    expect(searchOfQuestion2(DEFAULT_QUESTION2)).toEqual(Object.fromEntries(Object.keys(searchOfQuestion2(DEFAULT_QUESTION2)).map((key) => [key, undefined])))
    const q = { ...DEFAULT_QUESTION2, vedere: 'emitent' as const, familii: true, tip: ['lege'], an: { from: 2020, to: 2020 } }
    const search = searchOfQuestion2(q)
    expect(search['vedere']).toBe('familie')
    expect(search['an']).toBe('2020')
    expect(readQuestion2(search)).toEqual(q)
  })

  it('asks the layer for the tab at the level chosen', () => {
    expect(chartRead2(DEFAULT_QUESTION2)).toEqual(['breakdown', { lens: 'felul' }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, fin: true, felul: 'rule-making' })).toEqual(['breakdown', { felul: 'rule-making', lens: 'kind' }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, vedere: 'emitent', familii: true })).toEqual(['breakdown', { lens: 'family' }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, vedere: 'emitent' })).toEqual(['breakdown', { lens: 'issuer', limit: 50 }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, forma: 'timp', tip: ['lege'] })).toEqual(['series', { type: ['lege'], lens: 'felul' }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, forma: 'grila' })).toEqual(['grid', { lens: 'felul', by: 'type' }])
    // a cross with the issuers sets the families against the rows: ten columns, not hundreds
    expect(chartRead2({ ...DEFAULT_QUESTION2, forma: 'grila', cu: 'emitent' })).toEqual(['grid', { lens: 'felul', by: 'family' }])
    expect(chartRead2({ ...DEFAULT_QUESTION2, vedere: 'acte' })).toBeNull()
  })
})

describe('a row click', () => {
  it('filters by a group and opens its kinds; the same kind again drops the filter', () => {
    const drilled = pick(DEFAULT_QUESTION2, 'rule-making')
    expect(drilled).toMatchObject({ felul: 'rule-making', fin: true })
    const kind = pick(drilled, 'new_rules')
    expect(kind).toMatchObject({ felul: 'new_rules', fin: true })
    expect(pick(kind, 'new_rules').felul).toBeNull()
  })

  it('keeps the groups level for the uncertain and the unplaced, which have no kinds', () => {
    expect(pick(DEFAULT_QUESTION2, 'uncertain')).toMatchObject({ felul: 'uncertain', fin: false })
  })

  it('filters by a family and opens its issuers', () => {
    const families = { ...DEFAULT_QUESTION2, vedere: 'emitent' as const, familii: true }
    expect(pick(families, 'ministere')).toMatchObject({ familie: 'ministere', familii: false, emitent: null })
  })
})

describe('the headline', () => {
  it('names the whole flow, then each filter in a few words', () => {
    expect(sentenceOf(DEFAULT_QUESTION2)).toBe('Actele publicate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, tip: ['lege'], an: { from: 2015, to: 2024 }, familie: 'parlament', vedere: 'emitent' })).toBe(
      'Legile din 2015–2024, de la Parlament, pe emitenți',
    )
    // in time the headline names the years; crossed, both lenses
    expect(sentenceOf({ ...DEFAULT_QUESTION2, tip: ['ordonanta-urgenta'], forma: 'timp' })).toBe('Ordonanțele de urgență, pe ani')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, forma: 'grila' })).toBe('Actele publicate, după ce fac și tipuri')
    // the first phrase after the subject takes no comma
    expect(sentenceOf({ ...DEFAULT_QUESTION2, familie: 'guvern', vedere: 'emitent' })).toBe('Actele de la Guvern, pe emitenți')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, tip: ['ordin'], familie: 'ministere', vedere: 'emitent' })).toBe('Ordinele de la ministere, pe emitenți')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, populatie: 'stoc', vedere: 'tip' })).toBe('Actele din legislația așa cum este, pe tipuri')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, tip: ['lege', 'ordonanta-urgenta'], vedere: 'acte', ordine: 'citari' })).toBe('Legile și ordonanțele de urgență, cele mai citate')
    expect(sentenceOf({ ...DEFAULT_QUESTION2, felul: 'rule-making', populatie: 'stoc' })).toBe('Actele care stabilesc reguli, din legislația așa cum este, după ce fac')
  })
})

describe('the years', () => {
  const served = [
    { year: 1950, acts: [3, 1] },
    { year: 2022, acts: [10, 5] },
    { year: 2024, acts: [20, 0] },
  ]

  it('draws a bar for every calendar year and counts the acts outside the window', () => {
    expect(yearBars(served, 2022, 2024)).toEqual([
      { year: 2022, acts: 15 },
      { year: 2023, acts: 0 },
      { year: 2024, acts: 20 },
    ])
    expect(actsOutside(served, 2022, 2024)).toBe(4)
  })

  it('finds the fullest year, and none in an empty selection', () => {
    expect(fullestYear(yearBars(served, 2022, 2024))).toEqual({ year: 2024, acts: 20 })
    expect(fullestYear(yearBars([], 2022, 2024))).toBeNull()
  })
})

describe('the CSV', () => {
  it('quotes a comma and neutralises a formula', () => {
    expect(csvOf(['emitent', 'acte'], [['Guvernul, României', 5], ['=SUM(A1)', 2]])).toBe('emitent,acte\r\n"Guvernul, României",5\r\n\'=SUM(A1),2')
  })
})
