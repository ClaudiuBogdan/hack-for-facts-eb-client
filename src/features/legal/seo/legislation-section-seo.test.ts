import { describe, expect, it, vi } from 'vitest'

const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({
    _: (message: string) => (locale === 'en' ? `[en] ${message}` : message),
  })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

import { buildLegislationSectionHead, isLegislationSectionVariant } from './legislation-section-seo'

/**
 * The legislation section's pages name themselves to link unfurlers and search engines (legislation-plan.md §4.3):
 * their own `og:*`, one canonical, hreflang; a search with a term or a filtered view is `noindex,follow` (D1).
 */

const SITE = 'https://transparenta.eu'
type Head = ReturnType<typeof buildLegislationSectionHead>
const metaOf = (head: Head, key: string) => head.meta.find((entry) => entry.name === key || entry.property === key)?.content
const titleOf = (head: Head) => head.meta.find((entry) => 'title' in entry)?.title
const canonicalOf = (head: Head) => head.links.find((link) => link.rel === 'canonical')?.href

describe('buildLegislationSectionHead', () => {
  it.each([
    ['hub', '/legislation', 'Legislația României — Transparenta.eu'],
    ['search', '/legislation/search', 'Caută în legislație — Transparenta.eu'],
    ['changes', '/legislation/changes', 'Modificări legislative — Transparenta.eu'],
    ['analytics', '/legislation/analytics', 'Analiza legislației — Transparenta.eu'],
  ] as const)('names %s in its own title, social tags and canonical', (section, path, title) => {
    const head = buildLegislationSectionHead({ section, locale: 'ro', search: {}, siteUrl: SITE })
    expect(translatorFor).toHaveBeenLastCalledWith('ro', path)
    expect(titleOf(head)).toBe(title)
    expect(metaOf(head, 'og:title')).toBe(title)
    expect(metaOf(head, 'robots')).toBe('index,follow')
    expect(canonicalOf(head)).toBe(`${SITE}${path}`)
    expect((metaOf(head, 'description') ?? '').length).toBeLessThanOrEqual(160)
    expect(metaOf(head, 'og:description')).toBe(metaOf(head, 'description'))
  })

  it('writes the English page\'s head through the translator, under its English canonical', () => {
    const head = buildLegislationSectionHead({ section: 'hub', locale: 'en', search: { lang: 'en' }, siteUrl: SITE })
    expect(titleOf(head)).toBe('[en] Legislația României — Transparenta.eu')
    expect(canonicalOf(head)).toBe(`${SITE}/legislation?lang=en`)
    expect(metaOf(head, 'robots')).toBe('index,follow')
  })

  it('keeps a searched or filtered view out of the index, with no canonical', () => {
    const head = buildLegislationSectionHead({ section: 'search', locale: 'ro', search: { q: 'cod penal' }, siteUrl: SITE })
    expect(metaOf(head, 'robots')).toBe('noindex,follow')
    expect(canonicalOf(head)).toBeUndefined()
  })
})

describe('isLegislationSectionVariant', () => {
  it('counts only the page\'s own keys: never lang, utm_* or the root\'s', () => {
    for (const section of ['hub', 'search', 'changes', 'analytics'] as const) {
      expect(isLegislationSectionVariant(section, {})).toBe(false)
      expect(isLegislationSectionVariant(section, { lang: 'en', utm_source: 'x', fbclid: 'y' })).toBe(false)
    }
  })

  it('reads a search term or filter, a changes window or tab, an analytics question that is not the default', () => {
    expect(isLegislationSectionVariant('search', { q: 'cod penal' })).toBe(true)
    expect(isLegislationSectionVariant('search', { stare: 'abrogat' })).toBe(true)
    expect(isLegislationSectionVariant('search', { q: undefined })).toBe(false)
    expect(isLegislationSectionVariant('changes', { fila: 'legi-noi' })).toBe(true)
    expect(isLegislationSectionVariant('changes', { de: '2026-01-01' })).toBe(true)
    expect(isLegislationSectionVariant('analytics', { vedere: 'emitent' })).toBe(true)
    // D1 counts an own key's presence: the default question written out is a variant too (review #6).
    expect(isLegislationSectionVariant('analytics', { vedere: 'felul', forma: 'clasament' })).toBe(true)
    expect(isLegislationSectionVariant('analytics', { vedere: 'nonsense' })).toBe(true)
    expect(isLegislationSectionVariant('hub', { clasament: 'citate' })).toBe(true)
  })

  it('reads the analysis page\'s acts tab and families level as views of the page, as its other tabs', () => {
    for (const vedere of ['emitent', 'familie', 'acte']) {
      expect(isLegislationSectionVariant('analytics', { vedere })).toBe(true)
      const head = buildLegislationSectionHead({ section: 'analytics', locale: 'ro', search: { vedere }, siteUrl: SITE })
      expect(metaOf(head, 'robots')).toBe('noindex,follow')
      expect(canonicalOf(head)).toBeUndefined()
    }
  })
})
