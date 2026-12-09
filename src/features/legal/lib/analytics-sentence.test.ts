import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_QUESTION, filterCount, type Question } from './analytics-question'
import { axisWords, phrasesOf, sentenceOf, subjectOf, withoutPhrase } from './analytics-sentence'

// the catalogue's view of a message: the test's `t` records what each call asks for
const { asked } = vi.hoisted(() => ({ asked: [] as unknown[] }))
vi.mock('@lingui/core/macro', async (importOriginal) => {
  const macro = await importOriginal<typeof import('@lingui/core/macro')>()
  return {
    ...macro,
    t: (first: TemplateStringsArray | { readonly message: string }, ...values: unknown[]) => {
      asked.push(first)
      return (macro.t as (...args: unknown[]) => string)(first, ...values)
    },
  }
})

describe('the headline', () => {
  it('names the whole flow, then each filter in a few words', () => {
    expect(sentenceOf(DEFAULT_QUESTION)).toBe('Actele publicate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['lege'], an: { from: 2015, to: 2024 }, familie: 'parlament', vedere: 'emitent' })).toBe(
      'Legile din 2015–2024, de la Parlament, pe emitenți',
    )
    // in time the headline names the years; crossed, both lenses
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['ordonanta-urgenta'], forma: 'timp' })).toBe('Ordonanțele de urgență, pe ani')
    expect(sentenceOf({ ...DEFAULT_QUESTION, forma: 'grila' })).toBe('Actele publicate, după ce fac și tipuri')
    // the first phrase after the subject takes no comma
    expect(sentenceOf({ ...DEFAULT_QUESTION, familie: 'guvern', vedere: 'emitent' })).toBe('Actele de la Guvern, pe emitenți')
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['ordin'], familie: 'ministere', vedere: 'emitent' })).toBe('Ordinele de la ministere, pe emitenți')
    expect(sentenceOf({ ...DEFAULT_QUESTION, populatie: 'stoc', vedere: 'tip' })).toBe('Actele din legislația așa cum este, pe tipuri')
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['lege', 'ordonanta-urgenta'], vedere: 'acte', ordine: 'citari' })).toBe('Legile și ordonanțele de urgență, cele mai citate')
    expect(sentenceOf({ ...DEFAULT_QUESTION, felul: 'rule-making', populatie: 'stoc' })).toBe('Actele care stabilesc reguli, din legislația așa cum este, după ce fac')
  })

  it('names a single year, an issuer, a versions band, a kind and the remainders', () => {
    expect(sentenceOf({ ...DEFAULT_QUESTION, an: { from: 2020, to: 2020 } })).toBe('Actele din 2020, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, emitent: 'Guvernul', vedere: 'tip' })).toBe('Actele de la Guvernul, pe tipuri')
    expect(sentenceOf({ ...DEFAULT_QUESTION, dinamica: 3, vedere: 'dinamica' })).toBe('Actele cu 10 sau mai multe versiuni listate, după versiuni')
    expect(sentenceOf({ ...DEFAULT_QUESTION, felul: 'new_rules', fin: true })).toBe('Actele de felul „reguli noi”, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, felul: 'uncertain' })).toBe('Actele cu încadrare nesigură, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, felul: 'unplaced' })).toBe('Actele neîncadrate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, familie: 'fara_emitent' })).toBe('Actele fără emitent, după ce fac')
  })

  it('names each versions band in a whole phrase', () => {
    expect(sentenceOf({ ...DEFAULT_QUESTION, dinamica: 0 })).toBe('Actele fără versiuni listate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, dinamica: 1 })).toBe('Actele cu 1–2 versiuni listate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, dinamica: 2 })).toBe('Actele cu 3–9 versiuni listate, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, dinamica: 3 })).toBe('Actele cu 10 sau mai multe versiuni listate, după ce fac')
  })

  it('gives the headline\'s „fără emitent" and „neîncadrate" a message of their own, the Romanian unchanged', () => {
    asked.length = 0
    expect(sentenceOf({ ...DEFAULT_QUESTION, familie: 'fara_emitent' })).toBe('Actele fără emitent, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, felul: 'unplaced' })).toBe('Actele neîncadrate, după ce fac')
    expect(asked).toContainEqual({ message: 'fără emitent', context: 'headline' })
    expect(asked).toContainEqual({ message: 'neîncadrate', context: 'headline' })
  })

  it('names a type it has no subject for by its key, lower-cased after the first', () => {
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['xyz'] })).toBe('Actele de tip xyz, după ce fac')
    expect(sentenceOf({ ...DEFAULT_QUESTION, tip: ['hotarare', 'lege', 'ordin'] })).toBe('Hotărârile, legile și ordinele, după ce fac')
  })

  it('ends on how the tab reads the selection', () => {
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'legaturi' })).toBe(': cum se leagă')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'acte' })).toBe(', cele mai modificate')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'decizii' })).toBe(', cele mai numite în decizii')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'versiuni' })).toBe(', cu cele mai multe versiuni')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'acte', ordine: 'an' })).toBe(', cele mai noi')
    // the families level and the cross by issuers (always by family) name the families
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })).toBe(', pe familii de emitenți')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true, forma: 'grila' })).toBe(', pe familii de emitenți și tipuri')
    expect(axisWords({ ...DEFAULT_QUESTION, forma: 'grila', cu: 'emitent' })).toBe(', după ce fac și familii de emitenți')
    expect(sentenceOf({ ...DEFAULT_QUESTION, vedere: 'emitent', familii: true })).toBe('Actele publicate, pe familii de emitenți')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'emitent', forma: 'grila', cu: 'dinamica' })).toBe(', pe emitenți și versiuni')
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'tip', forma: 'grila', cu: 'felul' })).toBe(', pe tipuri și ce fac')
    // the tabs that name acts have no form: in time or crossed reads as a list
    expect(axisWords({ ...DEFAULT_QUESTION, vedere: 'acte', forma: 'timp' })).toBe(', cele mai modificate')
  })

  it('says „publicate" only when nothing is filtered', () => {
    expect(subjectOf(DEFAULT_QUESTION)).toBe('Actele publicate')
    expect(subjectOf({ ...DEFAULT_QUESTION, an: { from: 2020, to: 2020 } })).toBe('Actele')
    expect(subjectOf({ ...DEFAULT_QUESTION, tip: ['lege'] })).toBe('')
  })
})

describe('the headline\'s phrases', () => {
  const q: Question = {
    ...DEFAULT_QUESTION,
    populatie: 'stoc',
    tip: ['lege'],
    felul: 'rule-making',
    an: { from: 2015, to: 2024 },
    familie: 'guvern',
    emitent: 'Guvernul',
    dinamica: 1,
  }

  it('are one a filter, in the order they are read, each with its field', () => {
    expect(phrasesOf(q).map((phrase) => phrase.field)).toEqual(['tip', 'felul', 'an', 'familie', 'emitent', 'dinamica', 'populatie'])
    expect(phrasesOf(DEFAULT_QUESTION)).toEqual([])
  })

  it('are as many as the filters counted', () => {
    const questions: readonly Question[] = [DEFAULT_QUESTION, q, { ...DEFAULT_QUESTION, populatie: 'stoc' }, { ...DEFAULT_QUESTION, tip: ['lege', 'ordin'], emitent: 'Guvernul' }]
    for (const question of questions) expect(filterCount(question)).toBe(phrasesOf(question).length)
  })

  it('each lose their own filter only', () => {
    expect(withoutPhrase(q, 'tip')).toEqual({ ...q, tip: [] })
    expect(withoutPhrase(q, 'populatie')).toEqual({ ...q, populatie: 'flux' })
    expect(withoutPhrase(q, 'felul')).toEqual({ ...q, felul: null })
    expect(withoutPhrase(q, 'an')).toEqual({ ...q, an: null })
    expect(withoutPhrase(q, 'familie')).toEqual({ ...q, familie: null })
    expect(withoutPhrase(q, 'emitent')).toEqual({ ...q, emitent: null })
    expect(withoutPhrase(q, 'dinamica')).toEqual({ ...q, dinamica: null })
  })
})
