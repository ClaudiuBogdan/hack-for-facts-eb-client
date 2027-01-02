import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, HeadContent, RouterContextProvider, type AnyRoute } from '@tanstack/react-router'
import { getSsrStatus } from '@tanstack/react-router/ssr/server'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FUNKY } from '@/features/ngos/organization/test/fixtures'
import { SHARE_CARDS, type ShareCardId } from '@/lib/share-cards'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'

/**
 * The share picture in the server's HTML head, on the site's real route tree with every route's own `head`. The reads are
 * left out: a page's loader gives the data named here, or none.
 */

// The preferences the root reads from cookies; an English language cookie stands for any reader's.
vi.mock('@/lib/user-preferences', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-preferences')>()),
  readRequestCookie: async (name: string) => (name === 'user-locale' ? 'en' : null),
  readUserCurrencyPreference: async () => 'RON',
  readUserInflationAdjustedPreference: async () => false,
}))
vi.mock('@/components/data-trust/page-notice-cookie', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/data-trust/page-notice-cookie')>()),
  readDismissedNotices: async () => [],
}))
vi.mock('@/config/env', () => ({
  env: { VITE_APP_ENVIRONMENT: 'test', VITE_API_URL: 'http://localhost:3000', NODE_ENV: 'test' },
  getSiteUrl: () => 'https://transparenta.eu',
  getRuntimeConfigBootstrapScript: () => '',
  isNgoRegistryEnabled: () => false,
  isAnafSecondaryLinksEnabled: () => false,
}))

// The tests' stand-in for Lingui keeps no messages; the language switch between two pages adds to them, as the real one does.
Object.assign((await import('@lingui/core')).i18n, { messages: {} })
const { routeTree } = await import('@/routeTree.gen')

function everyRoute(route: AnyRoute): AnyRoute[] {
  return [route, ...Object.values((route.children ?? {}) as Record<string, AnyRoute>).flatMap(everyRoute)]
}

let loaded: unknown
beforeEach(() => {
  loaded = undefined
})
const router = (href: string) => createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [href] }), context: { queryClient: new QueryClient() }, isServer: true })
router('/')
for (const route of everyRoute(routeTree as unknown as AnyRoute)) {
  if (route.id === '__root__') continue
  route.options.loader = () => loaded
  route.options.beforeLoad = undefined
  // The page's own code: only its head is read here.
  route.lazyFn = undefined
  route.options.component = undefined
}

/** The share tags of the head the server writes for `href`. */
async function shareTags(href: string, loaderData?: unknown) {
  loaded = loaderData
  const instance = router(href)
  await instance.load()
  const html = renderToString(
    <RouterContextProvider router={instance}>
      <HeadContent />
    </RouterContextProvider>,
  )
  const of = (key: string) => [...html.matchAll(/<meta ([^>]*)\/>/gu)].map((match) => match[1]!).filter((tag) => tag.includes(`"${key}"`)).map((tag) => /content="([^"]*)"/u.exec(tag)?.[1]?.replace(/&amp;/gu, '&'))
  return {
    status: getSsrStatus(instance),
    image: of('og:image'),
    alt: of('og:image:alt'),
    size: [...of('og:image:width'), ...of('og:image:height')],
    card: of('twitter:card'),
    twitterImage: [...of('twitter:image'), ...of('twitter:image:src')],
    twitterAlt: of('twitter:image:alt'),
    title: of('og:title'),
    description: of('og:description'),
    robots: of('robots'),
    html,
  }
}

function expectCard(tags: Awaited<ReturnType<typeof shareTags>>, card: ShareCardId, locale: 'ro' | 'en') {
  const address = `https://transparenta.eu/assets/images/share/${card}-${locale}.png?iv=${SHARE_IMAGE_VERSIONS.card}`
  expect(tags.image).toEqual([address])
  expect(tags.twitterImage).toEqual([address])
  expect(tags.size).toEqual(['1200', '630'])
  expect(tags.card).toEqual(['summary_large_image'])
  expect(tags.alt).toEqual([`${SHARE_CARDS[card][locale].join('. ')}. Transparenta.eu`.replace(/\u00a0/gu, ' ')])
  expect(tags.twitterAlt).toEqual(tags.alt)
}

const HUB_FIGURES = { registered: 3, added: 2, year: 2025, revenue: 1, financeYear: 2025, capturedAt: '2026-12-01', firstYear: 1990, registryUrl: 'https://example.test', financeUrl: 'https://example.test' }

const PAGES = ([
  ['/', 'general'],
  ['/parlament', 'parliament'],
  ['/parlament/voturi', 'parliament'],
  ['/parlament/proiecte/23604', 'parliament'],
  ['/alegeri', 'elections'],
  ['/alegeri/ro:presidential:2024', 'elections'],
  ['/procurement', 'procurement'],
  ['/procurement/suppliers/1590082', 'procurement'],
  ['/justice', 'justice'],
  ['/justice/cases/J_BUC/1-2-2020', 'justice'],
  ['/legislation', 'legislation'],
  ['/legislation/search', 'legislation'],
  ['/companies', 'companies', { seo: { activeFirms: 3, newFirms: 2, fiscalYear: 2025, firstYear: 2008, registryPeriod: '2026-11', capturedAt: '2026-12-01' } }],
  ['/companies/analytics', 'companies'],
  ['/public-institutions', 'institutions'],
  ['/entities/4305857', 'institutions'],
  ['/ngos', 'ngos', { seo: HUB_FIGURES }],
  ['/ngos/4433775', 'ngos', { organization: FUNKY, statementsRead: { status: 'failed' } }],
  ['/public-enterprises', 'public-enterprises', { seo: { members: 3, local: 2, central: 1, authorities: 2, generatedAt: '2026-12-01', financialYear: 2025, sources: [] } }],
  ['/public-enterprises/1590082', 'public-enterprises', { cui: '1590082', complete: true, seo: { cui: '1590082', name: 'Exemplu SA', authority: null, authoritySource: null, historical: false } }],
  ['/public-enterprises/authorities/4305857', 'public-enterprises', { seo: { cui: '4305857', name: 'Primăria Exemplu', listed: 1, announcedOnly: 0, year: 2025 } }],
  ['/ins', 'ins'],
  ['/ins/seturi', 'ins'],
  ['/map', 'map'],
  ['/privacy', 'general'],
  ['/national-budget/analytics', 'general'],
  ['/pnrr/proiecte/pnrr-project-v1%3Aexemplu', 'general'],
  // A release the source holds back has no card; one not read in time leaves the page its own (below).
  ['/pnrr', 'general', { seeded: true, head: { releaseId: 'pnrr-release-v1:exemplu', releaseState: 'abstained', mipeProjectsAsOf: null, ordsPaymentsCaptureAsOf: null } }],
] as readonly (readonly [href: string, card: ShareCardId, loaderData?: unknown])[]).map(([href, card, loaderData]) => ({ href, card, loaderData }))

describe('the share picture in the server’s head', () => {
  it.each(PAGES)('$href shows the card $card, in the language of its address', async ({ href, card, loaderData }) => {
    expectCard(await shareTags(href, loaderData), card, 'ro')
    expectCard(await shareTags(`${href}?lang=en`, loaderData), card, 'en')
  })

  it('reads the language from the address alone: an English cookie or a doubled `lang` leaves it Romanian', async () => {
    expectCard(await shareTags('/parlament'), 'parliament', 'ro')
    expectCard(await shareTags('/parlament?lang=en&lang=ro'), 'parliament', 'ro')
  })

  it.each([
    ['/nu-exista', 'general'],
    ['/companii/1590082', 'general'],
    // The router answers it from the section's own layout.
    ['/parlament/nu/exista/deloc', 'parliament'],
  ] as const)('%s, an address the site does not have, answers 404 with the card „%s", in its language', async (href, card) => {
    const tags = await shareTags(href)
    expect(tags.status).toBe(404)
    expectCard(tags, card, 'ro')
    expectCard(await shareTags(`${href}?lang=en`), card, 'en')
  })

  it('a page closed to previews shows its section’s card, and nothing of its subject', async () => {
    const tags = await shareTags('/companies/1590082', { cui: '1590082', seo: { cui: '1590082', name: 'Popescu Exemplu PFA', legalName: 'Popescu Exemplu PFA', open: false } })
    expectCard(tags, 'companies', 'ro')
    expect(tags.html).not.toContain('Popescu')
  })

  const LAW = {
    actId: '105735', citation: 'Decizia nr. 12/2020', actType: 'decizie', actYear: 2020, issuerSlug: null, issuerNamed: false, status: null, entryIntoForce: null,
    publication: null, portalUrl: null, aiDescription: null, knownAs: null, subject: null,
  }

  it('a law marked for a person shows the legislation card; any other law keeps its own', async () => {
    const closed = await shareTags('/legislation/acts/105735', { act: {}, seo: { ...LAW, indexable: false } })
    expectCard(closed, 'legislation', 'ro')
    const open = await shareTags('/legislation/acts/105735?lang=en', { act: {}, seo: { ...LAW, indexable: true } })
    expect(open.image).toEqual([`https://transparenta.eu/legislation/acts/105735/share-image.png?lang=en&iv=${SHARE_IMAGE_VERSIONS['legal-act']}`])
    expect(open.twitterImage).toEqual(open.image)
    expect(open.alt).toHaveLength(1)
    expect(open.alt[0]).toContain('Decizia nr. 12/2020')
  })

  it('a page with a card of its own keeps it, with its own words', async () => {
    const budget = await shareTags('/national-budget?an=2024&lang=en')
    const address = `https://transparenta.eu/national-budget/share-image.png?an=2024&lang=en&iv=${SHARE_IMAGE_VERSIONS['national-budget']}`
    expect(budget.image).toEqual([address])
    expect(budget.twitterImage).toEqual([address])
    expect(budget.alt).toHaveLength(1)
    expect(budget.alt[0]).not.toContain(SHARE_CARDS.general.en[0])
    expect(budget.twitterAlt).toEqual(budget.alt)

    // Its release not read in time: the card reads it when it is fetched.
    const pnrr = await shareTags('/pnrr?lang=en', { seeded: false, head: null })
    expect(pnrr.image).toEqual([`https://transparenta.eu/pnrr/share-image.png?lang=en&iv=${SHARE_IMAGE_VERSIONS.pnrr}`])
    expect(pnrr.twitterImage).toEqual(pnrr.image)

    const company = await shareTags('/companies/1590082', { cui: '1590082', seo: { cui: '1590082', name: 'Exemplu SA', legalName: 'Exemplu SA', open: true, pictured: true } })
    expect(company.image).toEqual([`https://transparenta.eu/companies/1590082/share-image.png?iv=${SHARE_IMAGE_VERSIONS.company}`])
    expect(company.alt[0]).toContain('Exemplu SA')
    expect(company.twitterAlt).toEqual(company.alt)
    expectCard(await shareTags('/companies/1590082', { cui: '1590082', seo: { cui: '1590082', name: 'Exemplu SA', legalName: 'Exemplu SA', open: true, pictured: false } }), 'companies', 'ro')
  })
})

describe('the words a shared link shows', () => {
  it('speaks the language of the address on a page without words of its own', async () => {
    const romanian = await shareTags('/cookies')
    expect(romanian.title).toEqual(['Transparenta.eu - Date despre finanțele publice din România'])
    expect(romanian.description).toEqual(['Explorează datele despre finanțele publice din România: grafice, hărți și analize.'])
    const english = await shareTags('/cookies?lang=en')
    expect(english.title).toEqual(['Transparenta.eu - Romania Public Finance Data'])
    expect(english.description).toEqual(['Explore Romania public finance data with charts, maps, and analytics.'])
  })

  it('previews the NGO registry by its own title', async () => {
    const tags = await shareTags('/ngos/registry', { seed: null, complete: true })
    expect(tags.title).toEqual(['Registrul ONG — Transparenta.eu'])
    expect(tags.robots).toEqual(['noindex,follow'])
  })
})
