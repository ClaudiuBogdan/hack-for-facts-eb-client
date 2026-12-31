import { describe, expect, it, vi } from 'vitest'

// Under Vitest the `msg` macro compiles to its text with the values in it. English is the catalogue's own sentence with the same values.
const { translatorFor } = await vi.hoisted(async () => {
  const { readFileSync } = await import('node:fs')
  const messages = readFileSync('src/locales/en/messages.po', 'utf8')
    .split('\n\n')
    .filter((entry) => entry.includes('/authority-portfolio-head.ts'))
    .map((entry) => {
      const [source, english] = ['msgid', 'msgstr'].map((key) => JSON.parse(new RegExp(`^${key} (".*")$`, 'mu').exec(entry)![1]!) as string)
      const pattern = source!.replace(/[.*+?^$()|[\]\\]/gu, '\\$&').replace(/\{(\w+)\}/gu, '(?<$1>.+)')
      return { source: new RegExp(`^${pattern}$`, 'u'), english: english! }
    })
  const inEnglish = (text: string) => {
    for (const { source, english } of messages) {
      const match = source.exec(text)
      if (match) return english.replace(/\{(\w+)\}/gu, (_, value: string) => match.groups![value]!)
    }
    throw new Error(`No English text for: ${text}`)
  }
  return { translatorFor: vi.fn((locale: string) => ({ _: (text: string) => (locale === 'en' ? inEnglish(text) : text) })) }
})
vi.mock('@/lib/i18n', () => ({ translatorFor }))
vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))

import { authorityPortfolioPath, buildAuthorityPortfolioHead, neutralAuthorityTitle } from './authority-portfolio-head'
import { authorityPortfolioSeo } from './authority-portfolio-seo'
import { portfolioFixture } from './test/portfolio-fixture'

const meta = (head: ReturnType<typeof buildAuthorityPortfolioHead>, key: string) => {
  const entry = head.meta.find((item) => ('name' in item && item.name === key) || ('property' in item && item.property === key))
  return entry && 'content' in entry ? entry.content : undefined
}

describe('the authority portfolio’s head', () => {
  it('works out what the head says from the portfolio', () => {
    expect(authorityPortfolioSeo(portfolioFixture('4374474'))).toEqual({
      cui: '4374474',
      name: 'Consiliul Judetean Hunedoara',
      county: 'Hunedoara',
      listed: 3,
      announcedOnly: 2,
      year: 2024,
    })
    expect(authorityPortfolioSeo(portfolioFixture('45699112'))).toMatchObject({ county: null, listed: 0, announcedOnly: 1 })
  })

  it('names the authority and what ANAF’s list gives it, in the request’s language', () => {
    const head = buildAuthorityPortfolioHead(authorityPortfolioSeo(portfolioFixture('4270740')), 'ro')
    expect(translatorFor).toHaveBeenCalledWith('ro', '/public-enterprises/authorities/4270740')
    expect(head.meta[0]).toEqual({ title: 'Consiliul Local Sibiu: întreprinderile publice — Transparenta.eu' })
    expect(meta(head, 'description')).toBe('Întreprinderile publice pe care lista ANAF le pune sub Consiliul Local Sibiu (4), cu starea fiecăreia după fiecare sursă și cifrele din 2024.')
    expect(meta(head, 'robots')).toBe('index,follow')
    expect(head.links).toEqual([
      { rel: 'canonical', href: 'https://transparenta.eu/public-enterprises/authorities/4270740' },
      { rel: 'alternate', hrefLang: 'ro', href: 'https://transparenta.eu/public-enterprises/authorities/4270740' },
      { rel: 'alternate', hrefLang: 'en', href: 'https://transparenta.eu/public-enterprises/authorities/4270740?lang=en' },
      { rel: 'alternate', hrefLang: 'x-default', href: 'https://transparenta.eu/public-enterprises/authorities/4270740' },
    ])
    expect(JSON.parse(head.scripts[0]!.children)).toEqual({ '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://transparenta.eu/public-enterprises/authorities/4270740#organization', name: 'Consiliul Local Sibiu', taxID: '4270740' })
  })

  it('says the announcements’ count for an authority only they name, and gives English its own canonical', () => {
    const head = buildAuthorityPortfolioHead(authorityPortfolioSeo(portfolioFixture('45699112')), 'en')
    expect(translatorFor).toHaveBeenCalledWith('en', '/public-enterprises/authorities/45699112')
    expect(meta(head, 'description')).toBe(
      'The public enterprises for which AMEPIP’s selection announcements name Asociatia de Dezvoltare Intercomunitara Transport Metropolitan Sibiu as the authority (1), with each one’s status by every source and its 2024 figures.',
    )
    expect(head.links?.[0]).toEqual({ rel: 'canonical', href: 'https://transparenta.eu/public-enterprises/authorities/45699112?lang=en' })
  })

  it.each([
    ['CONSILIUL LOCAL IZVOARELE', 'GIURGIU', 'Consiliul Local Izvoarele (Giurgiu)'],
    ['CONSILIUL LOCAL IZVOARELE', 'TELEORMAN', 'Consiliul Local Izvoarele (Teleorman)'],
    ['CONSILIUL LOCAL IZVOARELE', 'TULCEA', 'Consiliul Local Izvoarele (Tulcea)'],
    ['CONSILIUL LOCAL ALBAC', 'ALBA', 'Consiliul Local Albac (Alba)'],
    ['CONSILIUL LOCAL BALS', 'OLT', 'Consiliul Local Bals (Olt)'],
    ['CONSILIUL LOCAL CLUJ-NAPOCA', 'CLUJ', 'Consiliul Local Cluj-Napoca'],
    ['CONSILIUL GENERAL AL MUNICIPIULUI BUCURESTI', 'MUNICIPIUL BUCUREȘTI', 'Consiliul General al Municipiului Bucuresti'],
    ['MINISTERUL FINANTELOR', 'MUNICIPIUL BUCUREȘTI', 'Ministerul Finantelor'],
    ['CONSILIUL LOCAL SECTORUL', 'MUNICIPIUL BUCUREȘTI', 'Consiliul Local Sectorul'],
    ['CONSILIUL JUDETEAN HUNEDOARA', 'HUNEDOARA', 'Consiliul Judetean Hunedoara'],
    ['CONSILIUL LOCAL IZVOARELE', null, 'Consiliul Local Izvoarele'],
  ])('tells namesakes apart: %s of %s, in both languages', (name, county, inTitle) => {
    const portfolio = portfolioFixture('4270740')
    for (const announcedOnly of [false, true]) {
      const seo = authorityPortfolioSeo({ ...portfolio, authority: { ...portfolio.authority, name, county, ...(announcedOnly ? { s1001: [], jsonApt: ['2684932'] } : {}) } })
      // The description names no county, as before.
      const own = inTitle.replace(/ \([^)]*\)$/u, '')
      for (const [locale, titled, described] of [
        ['ro', 'întreprinderile publice', announcedOnly ? ` autoritatea ${own} (1), cu starea ` : ` sub ${own} (4), cu starea `],
        ['en', 'its public enterprises', announcedOnly ? ` name ${own} as the authority (1), with ` : ` under ${own} (4), with `],
      ] as const) {
        const head = buildAuthorityPortfolioHead(seo, locale)
        const title = `${inTitle}: ${titled} — Transparenta.eu`
        expect(head.meta[0]).toEqual({ title })
        expect([meta(head, 'og:title'), meta(head, 'twitter:title')]).toEqual([title, title])
        expect(meta(head, 'description')).toContain(described)
        expect([meta(head, 'og:description'), meta(head, 'twitter:description')]).toEqual([meta(head, 'description'), meta(head, 'description')])
      }
    }
  })

  it('does not index an authority no source names, nor put its CUI forward as a name', () => {
    const seo = { ...authorityPortfolioSeo(portfolioFixture('45699112')), name: null }
    const head = buildAuthorityPortfolioHead(seo, 'ro')
    expect(head.meta[0]).toEqual({ title: 'Autoritatea cu CUI 45699112: întreprinderile publice — Transparenta.eu' })
    expect(meta(head, 'robots')).toBe('noindex,follow')
    expect(JSON.parse(head.scripts[0]!.children)).not.toHaveProperty('name')
  })

  it('builds its addresses', () => {
    expect(authorityPortfolioPath('4270740')).toBe('/public-enterprises/authorities/4270740')
    expect(neutralAuthorityTitle('4270740')).toBe('CUI 4270740 — Transparenta.eu')
  })
})
