import { describe, expect, it } from 'vitest'
import { classificationPageFacts } from './classification-page-facts'
import { buildClassificationCodeHead, buildClassificationIndexHead } from './classification-page-head'

/**
 * `/classifications/{functional,economic}/$code` sent every code the same generic shell — title "Transparenta.eu", no
 * canonical, no robots (GSC-001 audit A1), the failure that folded distinct Parliament bills. Each code now names itself
 * from the static lists, on the server.
 */
const SITE = 'https://transparenta.eu'
type Head = ReturnType<typeof buildClassificationCodeHead>
const titleOf = (head: Head) => head.meta?.find((tag) => 'title' in tag)?.title
const robotsOf = (head: Head) => head.meta?.find((tag) => tag.name === 'robots')?.content
const canonicalOf = (head: Head) => (head.links ?? []).filter((link) => link.rel === 'canonical').map((link) => link.href)

describe('classification page facts', () => {
  it('reads a code’s name, and its chapter for a sub-code, in the response’s language', () => {
    expect(classificationPageFacts('functional', '70', 'ro')).toEqual({ kind: 'functional', code: '70', name: 'Locuințe, servicii și dezvoltare publică', chapter: null, inBothLanguages: true })
    expect(classificationPageFacts('functional', '65.02', 'ro')).toMatchObject({ code: '65.02', name: 'Servicii publice descentralizate', chapter: 'Învățământ' })
    expect(classificationPageFacts('economic', '10', 'en')).toMatchObject({ code: '10', name: 'Personnel expenses' })
  })

  it('reads `70.00` as the code `70`, and knows no unknown code', () => {
    expect(classificationPageFacts('functional', '70.00', 'ro')?.code).toBe('70')
    expect(classificationPageFacts('functional', '99.99', 'ro')).toBeNull()
  })
})

describe('classification heads (GSC-001 A1)', () => {
  it('gives two codes two titles and two self-canonicals, neither the generic shell', () => {
    const housing = buildClassificationCodeHead({ facts: classificationPageFacts('functional', '70', 'ro'), siteUrl: SITE, locale: 'ro' })
    const education = buildClassificationCodeHead({ facts: classificationPageFacts('functional', '65', 'ro'), siteUrl: SITE, locale: 'ro' })
    expect(titleOf(housing)).toBe('70 Locuințe, servicii și dezvoltare publică — Clasificația funcțională — Transparenta.eu')
    expect(titleOf(housing)).not.toBe(titleOf(education))
    expect(canonicalOf(housing)).toEqual(['https://transparenta.eu/classifications/functional/70'])
    expect(canonicalOf(education)).toEqual(['https://transparenta.eu/classifications/functional/65'])
    expect(robotsOf(housing)).toBe('index,follow')
  })

  it('names a sub-code with its chapter, the English page under ?lang=en', () => {
    const sub = buildClassificationCodeHead({ facts: classificationPageFacts('functional', '65.02', 'en'), siteUrl: SITE, locale: 'en' })
    expect(titleOf(sub)).toMatch(/^65\.02 Education: Decentralized public services — /u)
    expect(canonicalOf(sub)).toEqual(['https://transparenta.eu/classifications/functional/65.02?lang=en'])
  })

  it('keeps a code it does not know out of the index; a client navigation adds nothing', () => {
    expect(robotsOf(buildClassificationCodeHead({ facts: null, siteUrl: SITE, locale: 'ro' }))).toBe('noindex,follow')
    expect(buildClassificationCodeHead({ facts: undefined, siteUrl: SITE, locale: 'ro' })).toEqual({})
  })

  it('names a code the site\'s list does not hold by its number, with the name the API gives it if any, still out of the index', () => {
    const unnamed = buildClassificationCodeHead({ facts: null, unlisted: { kind: 'functional', code: '20.04', name: '' }, siteUrl: SITE, locale: 'ro' })
    expect(titleOf(unnamed)).toBe('20.04 — Clasificația funcțională — Transparenta.eu')
    const named = buildClassificationCodeHead({ facts: null, unlisted: { kind: 'economic', code: '10.01.01', name: 'Salarii de baza' }, siteUrl: SITE, locale: 'en' })
    expect(titleOf(named)).toMatch(/^10\.01\.01 Salarii de baza — /u)
    for (const head of [unnamed, named]) {
      expect(robotsOf(head)).toBe('noindex,follow')
      expect(canonicalOf(head)).toEqual([])
    }
  })

  it('indexes the list under its own address, and keeps a search of it out', () => {
    const list = buildClassificationIndexHead({ kind: 'economic', siteUrl: SITE, locale: 'ro', search: {} })
    expect(canonicalOf(list)).toEqual(['https://transparenta.eu/classifications/economic'])
    expect(titleOf(list)).not.toBe('Transparenta.eu')
    expect(robotsOf(buildClassificationIndexHead({ kind: 'economic', siteUrl: SITE, locale: 'ro', search: { q: 'salarii' } }))).toBe('noindex,follow')
  })
})

describe('classification heads, review fixes', () => {
  it('never says a revenue code is spent: the functional list holds receipts too', () => {
    const revenue = buildClassificationCodeHead({ facts: classificationPageFacts('functional', '01', 'ro'), siteUrl: SITE, locale: 'ro' })
    const description = revenue.meta?.find((tag) => tag.name === 'description')?.content ?? ''
    expect(description).not.toMatch(/cheltuie/u)
    // What the page has, and no sums, which it does not show.
    expect(description).toMatch(/^Codul \S+ din Clasificația funcțională: .+\. Denumirea oficială și locul lui în clasificație: din ce face parte și ce cuprinde\.$/u)
    const list = buildClassificationIndexHead({ kind: 'functional', siteUrl: SITE, locale: 'ro', search: {} })
    expect(list.meta?.find((tag) => tag.name === 'description')?.content).not.toMatch(/^Pentru ce cheltuie/u)
  })

  it('offers an English page only for a code the English list holds', () => {
    // Both lists hold the same codes since 24 December 2026; a code of one alone is offered in that language.
    const facts = classificationPageFacts('economic', '10', 'ro')
    const head = buildClassificationCodeHead({ facts: facts && { ...facts, inBothLanguages: false }, siteUrl: SITE, locale: 'ro' })
    expect((head.links ?? []).some((link) => link.hrefLang === 'en')).toBe(false)
    expect(classificationPageFacts('economic', '10', 'ro')?.inBothLanguages).toBe(true)
  })

  it('keeps 00 out of the index in both languages: it is no code of the list but the absence of one', () => {
    for (const [locale, name] of [['ro', 'Fără clasificație economică'], ['en', 'No economic classification']] as const) {
      for (const code of ['00', '00.00']) {
        const facts = classificationPageFacts('economic', code, locale)
        expect(facts).toMatchObject({ code: '00', name, inBothLanguages: true })
        expect(robotsOf(buildClassificationCodeHead({ facts, siteUrl: SITE, locale }))).toBe('noindex,follow')
      }
    }
    expect(robotsOf(buildClassificationCodeHead({ facts: classificationPageFacts('economic', '10', 'en'), siteUrl: SITE, locale: 'en' }))).toBe('index,follow')
  })
})
