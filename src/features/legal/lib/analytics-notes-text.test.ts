import { describe, expect, it, vi } from 'vitest'
import { legalAnalyticsHeadSchema } from '@/schemas/legal-analytics'
import { legislationAnalyticsFixture } from '../mocks/fixtures/legislation-analytics'
import { analyticsNotes, disclosedLimits, readingSentence } from './analytics-notes-text'

// a Romanian page: its numbers as Romanian writes them (the test Lingui's own locale is "en")
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const head = legalAnalyticsHeadSchema.parse(legislationAnalyticsFixture.head.data)

describe('readingSentence', () => {
  it('states the audit for the audited rules only', () => {
    expect(readingSentence('felul-v6-2026-11-24')).toContain('385 de acte')
    const later = readingSentence('felul-v7-2027-01-10')
    expect(later).toContain('felul-v7-2027-01-10')
    expect(later).not.toContain('385')
    expect(later).not.toContain('94%')
  })

  it('claims no audit for a differently dated v6, nor without the layer\'s rules', () => {
    expect(readingSentence('felul-v6-2026-12-01')).not.toContain('385')
    const unknown = readingSentence(undefined)
    expect(unknown).not.toContain('385')
    expect(unknown).not.toContain('v6')
  })
})

describe('analyticsNotes', () => {
  it('gives the flow\'s uncertain and unplaced shares with their denominator', () => {
    const notes = analyticsNotes(head, 'flux').join('\n')
    expect(notes).toContain('Din toate actele publicate (227.202): încadrări nesigure 8,2%, neîncadrate 2,8%.')
  })

  it('says what the stock holds without calling it rule-making: one of its five kinds is not in that group', () => {
    const notes = analyticsNotes(head, 'flux').join('\n')
    expect(notes).toContain(
      'Stocul („legislația așa cum este"): actele care stau singure, încadrate ferm, de cinci feluri: reguli noi, norme de aplicare, parametri periodici, acorduri internaționale, organizarea instituțiilor. Definiție provizorie; starea (în vigoare/abrogat) nu e un filtru aici.',
    )
    expect(notes).not.toContain('actele care stabilesc reguli și stau singure')
  })

  it('gives no flow shares on the stock', () => {
    const notes = analyticsNotes(head, 'stoc').join('\n')
    expect(notes).not.toContain('8,2%')
    expect(notes).toContain('Stocul nu cuprinde încadrări nesigure sau acte neîncadrate.')
  })
})

const UNRECOGNISED = '„Tip nerecunoscut”: acte al căror tip din sursă nu e unul dintre tipurile normalizate (mai ales „doc” și „raport”, plus câteva tipuri scrise greșit).'
const CODES = 'Patru legi care sunt coduri apar „neîncadrate” la ce fac.'

describe('disclosedLimits', () => {
  it('says each limit the layer discloses in plain words, with no issue id', () => {
    const limits = disclosedLimits('felul-v6-2026-11-24')
    expect(limits).toContain(UNRECOGNISED)
    expect(limits.join('\n')).toContain('Consolidările Portalului sunt neoficiale')
    for (const limit of limits) expect(limit).not.toMatch(/LEG-/u)
    expect(limits.join('\n')).not.toContain('fără tip declarat')
  })

  it('says the codes placed „neîncadrate" as its own line, only for the felul rules that were audited', () => {
    expect(disclosedLimits('felul-v6-2026-11-24')).toContain(CODES)
    expect(disclosedLimits('felul-v7-2027-01-10').join('\n')).not.toContain('coduri')
    expect(disclosedLimits(undefined).join('\n')).not.toContain('coduri')
  })
})

describe('readingSentence, its grammar', () => {
  it('says the uncertain placements are counted in no group and not in the stock', () => {
    for (const rules of ['felul-v6-2026-11-24', 'felul-v7-2027-01-10', undefined]) {
      expect(readingSentence(rules)).toContain('sunt o clasă separată, care nu e numărată în nicio grupă și nici în stoc.')
    }
  })
})
