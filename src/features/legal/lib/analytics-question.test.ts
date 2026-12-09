import { describe, expect, it } from 'vitest'
import {
  DEFAULT_QUESTION,
  chartRead,
  crossOf,
  filterArgs,
  filterArgsEveryYear,
  filterCount,
  isFiltered,
  lensOf,
  pick,
  pickedKey,
  readQuestion,
  readyQuestions,
  searchOfQuestion,
  yearsRead,
  type Question,
} from './analytics-question'

describe('chartRead', () => {
  it('keeps the Felul level the reader chose in every form', () => {
    const fine = { ...DEFAULT_QUESTION, fin: true }
    expect(chartRead(fine)).toEqual(['breakdown', { lens: 'kind' }])
    expect(chartRead({ ...fine, forma: 'timp' })).toEqual(['series', { lens: 'kind' }])
    expect(chartRead({ ...fine, forma: 'grila' })).toEqual(['grid', { lens: 'kind', by: 'type' }])
    // a cross by the Felul axis sets its groups against the rows, whatever the level: few columns
    expect(chartRead({ ...fine, vedere: 'emitent', forma: 'grila', cu: 'felul' })).toEqual(['grid', { lens: 'issuer', by: 'felul' }])
  })

  it('asks for the issuer ranking with its limit, with the question\'s filter', () => {
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'emitent', populatie: 'stoc' })).toEqual(['breakdown', { population: 'stock', lens: 'issuer', limit: 50 }])
  })

  it('has no aggregate chart for the links and the acts', () => {
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'legaturi' })).toBeNull()
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'acte' })).toBeNull()
  })

  it('asks the layer for the tab at the level chosen', () => {
    expect(chartRead(DEFAULT_QUESTION)).toEqual(['breakdown', { lens: 'felul' }])
    expect(chartRead({ ...DEFAULT_QUESTION, fin: true, felul: 'rule-making' })).toEqual(['breakdown', { felul: 'rule-making', lens: 'kind' }])
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })).toEqual(['breakdown', { lens: 'family' }])
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'emitent' })).toEqual(['breakdown', { lens: 'issuer', limit: 50 }])
    expect(chartRead({ ...DEFAULT_QUESTION, forma: 'timp', tip: ['lege'] })).toEqual(['series', { type: ['lege'], lens: 'felul' }])
    expect(chartRead({ ...DEFAULT_QUESTION, forma: 'grila' })).toEqual(['grid', { lens: 'felul', by: 'type' }])
    // a cross with the issuers sets the families against the rows: ten columns, not hundreds
    expect(chartRead({ ...DEFAULT_QUESTION, forma: 'grila', cu: 'emitent' })).toEqual(['grid', { lens: 'felul', by: 'family' }])
    expect(chartRead({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true, forma: 'timp' })).toEqual(['series', { lens: 'family' }])
  })

  it('reads an old cross by the issuers as a cross by their families', () => {
    expect(chartRead(readQuestion({ forma: 'grila', cu: 'emitent' }))).toEqual(['grid', { lens: 'felul', by: 'family' }])
  })
})

describe('lensOf and crossOf', () => {
  it('names the layer\'s lens of a data tab at the level chosen', () => {
    expect(lensOf(DEFAULT_QUESTION)).toBe('felul')
    expect(lensOf({ ...DEFAULT_QUESTION, fin: true })).toBe('kind')
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'emitent' })).toBe('issuer')
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })).toBe('family')
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'tip' })).toBe('type')
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'dinamica' })).toBe('versions')
    // a tab that is not a column reads as the Felul axis, or as the tab asked
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'acte' })).toBe('felul')
    expect(lensOf({ ...DEFAULT_QUESTION, vedere: 'acte' }, 'tip')).toBe('type')
  })

  it('crosses with the reader\'s second lens, or the first other one', () => {
    expect(crossOf({ ...DEFAULT_QUESTION, forma: 'grila' })).toBe('tip')
    expect(crossOf({ ...DEFAULT_QUESTION, forma: 'grila', cu: 'dinamica' })).toBe('dinamica')
    // the tab's own lens is never its second
    expect(crossOf({ ...DEFAULT_QUESTION, vedere: 'tip', forma: 'grila', cu: 'tip' })).toBe('felul')
  })
})

describe('readQuestion', () => {
  it('keeps a long issuer name the layer issued', () => {
    const name = `Ministerul ${'Educației și Cercetării, '.repeat(120)}`.trim()
    expect(name.length).toBeGreaterThan(2000)
    expect(readQuestion({ emitent: name }).emitent).toBe(name)
  })

  it('reads an address the old page wrote as that page did', () => {
    const q = readQuestion({ vedere: 'emitent', tip: 'lege', an: '2015-2024', populatie: 'stoc', ordine: 'citari' })
    expect(q.vedere).toBe('emitent')
    expect(q.familii).toBe(false)
    expect(q.tip).toEqual(['lege'])
    expect(q.an).toEqual({ from: 2015, to: 2024 })
    expect(q.populatie).toBe('stoc')
    expect(q.ordine).toBe('citari')
    // the old hub links (`?ordine=citari#acte`): an order with no tab and no form opens the acts
    expect(readQuestion({ ordine: 'citari' })).toEqual({ ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'citari' })
    // never for an address with a chart form, which would lose its chart
    expect(readQuestion({ ordine: 'citari', forma: 'timp' })).toMatchObject({ vedere: 'felul', forma: 'timp' })
    expect(readQuestion({ ordine: 'citari', forma: 'grila' })).toMatchObject({ vedere: 'felul', forma: 'grila' })
    expect(readQuestion({ ordine: 'citari', vedere: 'tip' }).vedere).toBe('tip')
  })

  it('reads the families level and the acts tab, and a lens the layer does not serve as the default', () => {
    expect(readQuestion({ vedere: 'familie' })).toEqual({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })
    expect(readQuestion({ vedere: 'acte' })).toEqual({ ...DEFAULT_QUESTION, vedere: 'acte' })
    expect(readQuestion({ vedere: 'tema' })).toEqual(DEFAULT_QUESTION)
    expect(readQuestion({ vedere: 'domeniu' })).toEqual(DEFAULT_QUESTION)
    expect(readQuestion({ vedere: 'nonsense' })).toEqual(DEFAULT_QUESTION)
  })
})

describe('readQuestion, years', () => {
  it('takes a period inside 1800–2100, its endpoints included', () => {
    expect(readQuestion({ an: '1800-2100' }).an).toEqual({ from: 1800, to: 2100 })
    expect(readQuestion({ an: '2026' }).an).toEqual({ from: 2026, to: 2026 })
  })

  it('takes no period outside them', () => {
    expect(readQuestion({ an: '1799-1990' }).an).toBeNull()
    expect(readQuestion({ an: '2101' }).an).toBeNull()
    expect(readQuestion({ an: '1990-2101' }).an).toBeNull()
  })
})

describe('searchOfQuestion', () => {
  it('writes only what differs from the default, under the same twelve keys', () => {
    const search = searchOfQuestion(DEFAULT_QUESTION)
    expect(Object.keys(search).sort()).toEqual(['an', 'cu', 'dinamica', 'emitent', 'familie', 'felul', 'fin', 'forma', 'ordine', 'populatie', 'tip', 'vedere'])
    expect(Object.values(search).every((value) => value === undefined)).toBe(true)
  })

  it('writes the families level as a value of vedere, and only on the issuers\' tab', () => {
    expect(searchOfQuestion({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })['vedere']).toBe('familie')
    expect(searchOfQuestion({ ...DEFAULT_QUESTION, vedere: 'emitent' })['vedere']).toBe('emitent')
    expect(searchOfQuestion({ ...DEFAULT_QUESTION, vedere: 'acte' })['vedere']).toBe('acte')
    expect(searchOfQuestion({ ...DEFAULT_QUESTION, familii: true })['vedere']).toBeUndefined()
  })

  it('reads back what it wrote', () => {
    const questions: readonly Question[] = [
      // an order chosen on the acts, then another tab: the tab is written so the address does not read as the acts
      { ...DEFAULT_QUESTION, ordine: 'citari' },
      { ...DEFAULT_QUESTION, vedere: 'emitent', familii: true, tip: ['lege'], an: { from: 2020, to: 2020 } },
      { ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'citari', tip: ['lege', 'ordonanta-urgenta'] },
      {
        populatie: 'stoc',
        vedere: 'tip',
        familii: false,
        fin: true,
        forma: 'grila',
        cu: 'emitent',
        an: { from: 2015, to: 2024 },
        tip: ['hotarare', 'lege'],
        emitent: 'Guvernul',
        familie: 'guvern',
        felul: 'rule-making',
        dinamica: 2,
        ordine: 'decizii',
      },
    ]
    for (const q of questions) expect(readQuestion(searchOfQuestion(q))).toEqual(q)
  })
})

describe('filterArgs and the years read', () => {
  const q: Question = {
    ...DEFAULT_QUESTION,
    vedere: 'emitent',
    forma: 'grila',
    populatie: 'stoc',
    an: { from: 2015, to: 2020 },
    tip: ['lege'],
    familie: 'guvern',
  }

  it('drops only the period for every year', () => {
    expect(filterArgs(q)).toEqual({ population: 'stock', from: 2015, to: 2020, type: ['lege'], family: 'guvern' })
    expect(filterArgsEveryYear(q)).toEqual({ population: 'stock', type: ['lege'], family: 'guvern' })
  })

  it('reads the selection a year by the Felul axis, whatever the tab and the form, the period aside', () => {
    expect(yearsRead(q)).toEqual(['series', { population: 'stock', type: ['lege'], family: 'guvern', lens: 'felul' }])
    expect(yearsRead(DEFAULT_QUESTION)).toEqual(['series', { lens: 'felul' }])
    expect(yearsRead({ ...DEFAULT_QUESTION, vedere: 'acte', fin: true })).toEqual(['series', { lens: 'felul' }])
  })
})

describe('a row click', () => {
  it('filters by a group and opens its kinds; the same kind again drops the filter', () => {
    const drilled = pick(DEFAULT_QUESTION, 'rule-making')
    expect(drilled).toMatchObject({ felul: 'rule-making', fin: true })
    const kind = pick(drilled, 'new_rules')
    expect(kind).toMatchObject({ felul: 'new_rules', fin: true })
    expect(pick(kind, 'new_rules').felul).toBeNull()
  })

  it('keeps the groups level for the uncertain and the unplaced, which have no kinds', () => {
    expect(pick(DEFAULT_QUESTION, 'uncertain')).toMatchObject({ felul: 'uncertain', fin: false })
    expect(pick(DEFAULT_QUESTION, 'unplaced')).toMatchObject({ felul: 'unplaced', fin: false })
  })

  it('filters by a family and opens its issuers; an issuer, a type and a band filter as they are', () => {
    const families = { ...DEFAULT_QUESTION, vedere: 'emitent' as const, familii: true }
    expect(pick(families, 'ministere')).toMatchObject({ familie: 'ministere', familii: false, emitent: null })
    expect(pick({ ...families, familie: 'ministere' }, 'ministere').familie).toBeNull()
    const issuers = { ...DEFAULT_QUESTION, vedere: 'emitent' as const }
    expect(pick(issuers, 'Guvernul').emitent).toBe('Guvernul')
    expect(pick({ ...issuers, emitent: 'Guvernul' }, 'Guvernul').emitent).toBeNull()
    // the row of acts without an issuer is not an issuer to filter by
    expect(pick(issuers, '')).toEqual(issuers)
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'tip' }, 'lege').tip).toEqual(['lege'])
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'tip', tip: ['lege'] }, 'lege').tip).toEqual([])
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'dinamica' }, '2').dinamica).toBe(2)
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'dinamica', dinamica: 2 }, '2').dinamica).toBeNull()
  })

  it('keeps a chosen issuer when a family is picked: a pick never widens the selection', () => {
    const q = { ...DEFAULT_QUESTION, vedere: 'emitent' as const, familii: true, emitent: 'Guvernul' }
    expect(pick(q, 'guvern')).toMatchObject({ familie: 'guvern', emitent: 'Guvernul', familii: false })
    expect(readQuestion(searchOfQuestion(pick(readQuestion({ vedere: 'familie', emitent: 'Guvernul' }), 'guvern')))).toMatchObject({ familie: 'guvern', emitent: 'Guvernul' })
  })

  it('changes nothing on the tabs that name acts', () => {
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'acte' }, 'rule-making')).toEqual({ ...DEFAULT_QUESTION, vedere: 'acte' })
    expect(pick({ ...DEFAULT_QUESTION, vedere: 'legaturi' }, 'rule-making')).toEqual({ ...DEFAULT_QUESTION, vedere: 'legaturi' })
  })

  it('marks the row chosen on each tab', () => {
    expect(pickedKey({ ...DEFAULT_QUESTION, felul: 'rule-making' })).toBe('rule-making')
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true, familie: 'guvern', emitent: 'Guvernul' })).toBe('guvern')
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'emitent', familie: 'guvern', emitent: 'Guvernul' })).toBe('Guvernul')
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'tip', tip: ['lege'] })).toBe('lege')
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'tip', tip: ['hotarare', 'lege'] })).toBeNull()
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'dinamica', dinamica: 0 })).toBe('0')
    expect(pickedKey({ ...DEFAULT_QUESTION, vedere: 'acte', felul: 'rule-making' })).toBeNull()
  })
})

describe('isFiltered and filterCount', () => {
  it('counts the stock as a filter', () => {
    expect(isFiltered(DEFAULT_QUESTION)).toBe(false)
    expect(isFiltered({ ...DEFAULT_QUESTION, populatie: 'stoc' })).toBe(true)
    expect(filterCount({ ...DEFAULT_QUESTION, populatie: 'stoc' })).toBe(1)
  })

  it('counts each filter once, never the tab, the level, the form or the order', () => {
    expect(filterCount({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true, fin: true, forma: 'grila', ordine: 'citari' })).toBe(0)
    expect(
      filterCount({ ...DEFAULT_QUESTION, tip: ['lege', 'hotarare'], an: { from: 2015, to: 2024 }, emitent: 'Guvernul', familie: 'guvern', felul: 'rule-making', dinamica: 1 }),
    ).toBe(6)
  })
})

describe('readyQuestions', () => {
  it('asks each in plain words, grouped, and only sets an address the page reads back', () => {
    const ready = readyQuestions()
    expect(ready.length).toBeGreaterThan(0)
    for (const question of ready) {
      expect(question.group).not.toBe('')
      expect(question.text).toMatch(/\?$/u)
      expect(readQuestion(searchOfQuestion(question.to))).toEqual(question.to)
    }
    expect(ready.find((question) => question.text === 'Cine emite cele mai multe acte?')?.to).toEqual({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })
    expect(ready.find((question) => question.text === 'Care acte sunt modificate cel mai des?')?.to).toEqual({ ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'modificari' })
  })
})
