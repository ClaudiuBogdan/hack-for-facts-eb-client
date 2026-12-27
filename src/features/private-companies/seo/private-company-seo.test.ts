import { describe, expect, it, vi } from 'vitest'

// `msg` is mocked to the interpolated Romanian source (`src/test/mocks/lingui-core-macro.ts`), and the stand-in
// translator marks what it translates for `en`: the tests pin which strings go through Lingui, and in which language.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({
    _: (message: string) => (locale === 'en' ? `[en] ${message}` : message),
  })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

import { siteOrganizationId } from '@/lib/site-organization'
import { jsonLdNodes, jsonLdNodesOfType } from '@/test/json-ld'
import type { CompanySeoSnapshot } from './company-seo-snapshot'
import { buildPrivateCompanyDocumentTitle, buildPrivateCompanyRouteHead } from './private-company-seo'

/**
 * The company profile's head (contract C2–C5, companies-profile-plan §2 and §4): one builder for crawlers, link
 * unfurlers and agents. An open company names itself; a closed one (a person's business, an unsettled case) publishes
 * less than the page shows: no name, no figures, no JSON-LD, no social tags.
 */

const SITE = 'https://transparenta.eu'

const PETROM: CompanySeoSnapshot = {
  cui: '1590082',
  name: 'OMV Petrom SA',
  legalName: 'OMV PETROM SA',
  open: true,
  legalForm: 'SA',
  place: 'București',
  county: 'București',
  pictured: true,
  latest: { year: 2024, turnover: 30_123_456_789, employees: 7_512 },
}

const SOLE_TRADER: CompanySeoSnapshot = {
  cui: '10000000',
  name: 'Ion Popescu PFA',
  legalName: 'POPESCU ION PERSOANA FIZICA AUTORIZATA',
  open: false,
  legalForm: 'PFA',
  place: 'Gherla, Cluj',
  county: 'Cluj',
  pictured: false,
  latest: { year: 2024, turnover: 81_000, employees: 0 },
}

type Head = ReturnType<typeof buildPrivateCompanyRouteHead>
const metaOf = (head: Head, key: string) => head.meta.find((entry) => entry.name === key || entry.property === key)?.content
const titleOf = (head: Head) => head.meta.find((entry) => 'title' in entry)?.title
const linksOf = (head: Head, rel: string) => head.links.filter((link) => link.rel === rel)
const jsonLdOf = (head: Head) => head.scripts.map((script) => script.children).join('\n')

describe('the open company head', () => {
  const head = buildPrivateCompanyRouteHead({ seo: PETROM, locale: 'ro', siteUrl: SITE, search: {} })

  it('titles the page with the heading name and the CUI', () => {
    expect(titleOf(head)).toBe('OMV Petrom SA — CUI 1590082 — Transparenta.eu')
  })

  it('describes the company in at most 160 characters, with its last filed year', () => {
    const description = metaOf(head, 'description') ?? ''
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description).toContain('OMV Petrom SA')
    expect(description).toContain('2024')
    expect(description).toContain('7.512')
    expect(description).not.toMatch(/…$/u)
  })

  it('names one canonical, the language alternates and its markdown', () => {
    expect(metaOf(head, 'robots')).toBe('index,follow')
    expect(linksOf(head, 'canonical')).toEqual([{ rel: 'canonical', href: `${SITE}/companies/1590082` }])
    expect(linksOf(head, 'alternate').map((link) => link.hrefLang ?? link.type)).toEqual(['ro', 'en', 'x-default', 'text/markdown'])
    expect(metaOf(head, 'og:locale')).toBe('ro_RO')
    expect(metaOf(head, 'og:url')).toBe(`${SITE}/companies/1590082`)
  })

  it('describes the company in JSON-LD by what the page prints, no street and no founding date', () => {
    const jsonLd = jsonLdOf(head)
    const graph = JSON.parse(jsonLd)['@graph'] as Array<Record<string, unknown>>
    const company = graph.find((node) => node['@type'] === 'Organization')
    expect(company).toMatchObject({
      name: 'OMV Petrom SA',
      legalName: 'OMV PETROM SA',
      taxID: '1590082',
      identifier: { '@type': 'PropertyValue', propertyID: 'CUI', value: '1590082' },
      address: { '@type': 'PostalAddress', addressRegion: 'București', addressCountry: 'RO' },
    })
    expect(graph.find((node) => node['@type'] === 'WebPage')).toMatchObject({ url: `${SITE}/companies/1590082`, about: { '@id': company?.['@id'] } })
    expect(jsonLd).not.toMatch(/streetAddress|foundingDate|employee/u)
  })

  // Search Console (5 Dec 2026) read the inline sources as Dataset items: no description, a GovernmentOrganization
  // publisher. The sources are now the official addresses, and the site is the root's Organization node, by its @id.
  it('cites the ONRC catalogue and the statements’ sources by address, with no Dataset item at any depth', () => {
    const nodes = jsonLdNodes(head.scripts)
    const page = nodes.find((node) => node['@type'] === 'WebPage')

    expect(nodes.filter((node) => node['@type'] === 'Dataset')).toEqual([])
    expect(page?.isBasedOn).toEqual([
      'https://data.gov.ro/ro/organization/onrc',
      'https://data.gov.ro/organization/mfp',
      'https://www.anaf.ro/',
    ])
    // Owner, 5 December 2026: ANAF by its home page, never its web service nor that service's documentation.
    expect(JSON.stringify(nodes)).not.toMatch(/webservicesp\.anaf\.ro|doc_WS_Bilant/u)
    // The root's node is built on the configured site URL (`http://localhost:3000` in the test setup), not on the
    // request's origin (`SITE` here): the publisher must name that same node.
    expect(page?.publisher).toEqual({ '@id': 'http://localhost:3000#organization' })
    expect(page?.publisher).toEqual({ '@id': siteOrganizationId() })
  })

  it('names no government body: a company is an Organization, and the site only by reference', () => {
    expect(jsonLdNodesOfType(head.scripts, 'GovernmentOrganization')).toEqual([])
    expect(jsonLdNodesOfType(head.scripts, 'Organization').map((node) => node['@id'])).toEqual([`${SITE}/companies/1590082#company`])
  })

  it('keeps its breadcrumbs: home, companies, the company', () => {
    const page = jsonLdNodesOfType(head.scripts, 'WebPage')[0]
    expect(page?.breadcrumb).toMatchObject({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { position: 1, item: `${SITE}/` },
        { position: 2, item: `${SITE}/companies` },
        { position: 3, item: `${SITE}/companies/1590082` },
      ],
    })
  })
})

describe('the open company head in English', () => {
  const head = buildPrivateCompanyRouteHead({ seo: PETROM, locale: 'en', siteUrl: SITE, search: {} })

  it('is written in the request language, under its own address', () => {
    expect(metaOf(head, 'description')).toContain('[en]')
    expect(metaOf(head, 'og:locale')).toBe('en_US')
    // English by the request (a cookie can set it), not by the URL: the image stays Romanian (owner, 3 Dec 2026).
    expect(metaOf(head, 'og:image')).toBe(`${SITE}/companies/1590082/share-image.png?iv=4`)
    expect(metaOf(head, 'twitter:image')).toBe(metaOf(head, 'og:image'))
    const english = buildPrivateCompanyRouteHead({ seo: PETROM, locale: 'en', siteUrl: SITE, search: {}, imageLang: 'en' })
    expect(metaOf(english, 'og:image')).toBe(`${SITE}/companies/1590082/share-image.png?lang=en&iv=4`)
    expect(linksOf(head, 'canonical')).toEqual([{ rel: 'canonical', href: `${SITE}/companies/1590082?lang=en` }])
  })
})

describe('the picture of an open company', () => {
  const pictureOf = (seo: CompanySeoSnapshot, locale: 'ro' | 'en' = 'ro') => {
    const head = buildPrivateCompanyRouteHead({ seo, locale, siteUrl: SITE, search: {} })
    return [metaOf(head, 'og:image'), metaOf(head, 'og:image:alt')]
  }

  it('is described by what it shows', () => {
    expect(pictureOf(PETROM)[1]).toBe('OMV Petrom SA: vânzări (cifra de afaceri), an de an')
    expect(pictureOf(PETROM, 'en')[1]).toContain('OMV Petrom SA')
  })

  it('is the section\'s, with the section\'s words, where the card has nothing to show', () => {
    expect(pictureOf({ ...PETROM, pictured: false })).toEqual([undefined, undefined])
  })
})

describe('a view of the open company (D1)', () => {
  const head = buildPrivateCompanyRouteHead({ seo: PETROM, locale: 'ro', siteUrl: SITE, search: { plati: 'contracte' } })

  it('is kept out of the index, naming no other address', () => {
    expect(metaOf(head, 'robots')).toBe('noindex,follow')
    expect(linksOf(head, 'canonical')).toEqual([])
    expect(linksOf(head, 'alternate')).toEqual([])
    expect(metaOf(head, 'og:url')).toBeUndefined()
    expect(head.scripts).toEqual([])
  })
})

describe('the closed company head (PRIV-GC4D)', () => {
  const head = buildPrivateCompanyRouteHead({ seo: SOLE_TRADER, locale: 'ro', siteUrl: SITE, search: {} })

  it('titles the page without the name', () => {
    expect(titleOf(head)).toBe('Profil firmă — CUI 10000000 — Transparenta.eu')
  })

  it('carries no name, figure or place anywhere in the head', () => {
    const serialized = JSON.stringify(head)
    for (const fact of ['Popescu', 'POPESCU', 'Gherla', 'Cluj', '81']) expect(serialized).not.toContain(fact)
    expect(metaOf(head, 'description')).toBe('Profilul firmei în registrul ONRC și datele fiscale publice ANAF.')
  })

  it('is kept out of the index, with no social tags, JSON-LD or markdown', () => {
    expect(metaOf(head, 'robots')).toBe('noindex,follow')
    expect(head.meta.some((entry) => entry.property?.startsWith('og:') || entry.name?.startsWith('twitter:'))).toBe(false)
    expect(head.links).toEqual([])
    expect(head.scripts).toEqual([])
  })
})

describe('a description that would run long', () => {
  it('drops the place, then the figures, and never cuts a figure', () => {
    const long = { ...PETROM, name: 'SOCIETATEA COMERCIALA DE PRODUCTIE SI DISTRIBUTIE A ENERGIEI ELECTRICE SI TERMICE DIN ZONA DE NORD-EST A ROMANIEI SA' }
    const description = metaOf(buildPrivateCompanyRouteHead({ seo: long, locale: 'ro', siteUrl: SITE, search: {} }), 'description') ?? ''
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description).not.toMatch(/…$/u)
    expect(description.includes('7.512') || !/\d{4}/u.test(description.replace(/1590082/u, ''))).toBe(true)
  })
})

describe('buildPrivateCompanyDocumentTitle', () => {
  const translate = translatorFor('ro') as unknown as Parameters<typeof buildPrivateCompanyDocumentTitle>[1]

  it('is the same for the head and the browser tab', () => {
    expect(buildPrivateCompanyDocumentTitle({ cui: '1590082', name: 'OMV Petrom SA', open: true }, translate)).toBe('OMV Petrom SA — CUI 1590082 — Transparenta.eu')
    expect(buildPrivateCompanyDocumentTitle({ cui: '10000000', name: 'Ion Popescu PFA', open: false }, translate)).toBe('Profil firmă — CUI 10000000 — Transparenta.eu')
  })
})
