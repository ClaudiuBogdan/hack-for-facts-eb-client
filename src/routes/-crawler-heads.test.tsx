import { readFileSync } from 'node:fs'
import { createMemoryHistory, createRouter, HeadContent, RouterContextProvider, type AnyRoute } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FUNKY } from '@/features/ngos/organization/test/fixtures'
import { PURCHASE_RECORDS_IN_SEARCH } from '@/features/procurement/lib/purchase-records-search'
import { parseRouterSearch, stringifyAppSearch } from '@/lib/router-search-codec'
import { SITE_SHARE_WORDS } from '@/lib/share-cards'

/**
 * What the server sends a crawler (GSC-001): the site's real route tree, each route's own `beforeLoad`, loader and
 * `head`, and the real catalogues. A page kept in search names itself and its own address, in the language of the
 * address; one kept out says so and names no address; an address that only leads elsewhere is a permanent redirect.
 */

/** Where the request came in, and the site's configured address: none, unless a test sets it. */
const site = vi.hoisted(() => ({
  request: 'https://transparenta.eu/',
  env: { VITE_APP_ENVIRONMENT: 'test', VITE_API_URL: 'http://localhost:3000', NODE_ENV: 'test' } as Record<string, string>,
}))
vi.mock('@tanstack/react-start/server', () => ({
  setResponseStatus: vi.fn(),
  getRequest: () => new Request(site.request),
  getRequestUrl: () => new URL(site.request),
}))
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
  env: site.env,
  // What a head reads when it does not take the request's address: another one than the browser reads, which would then
  // add a second canonical.
  getSiteUrl: () => 'https://fallback.example',
  getApiBaseUrl: () => 'http://api.test',
  getRuntimeConfigBootstrapScript: () => '',
  isNgoRegistryEnabled: () => false,
  isAnafSecondaryLinksEnabled: () => false,
}))
// The stand-in for Lingui answers with the source text. A head is read here in the catalogues' own words, so a text left
// without its translation shows; one with a value in it keeps its source words.
vi.mock('@lingui/core', async (importOriginal) => {
  const standIn = await importOriginal<typeof import('@/test/mocks/lingui-core')>()
  const { generateMessageId } = await import('@lingui/message-utils/generateMessageId')
  const i18n = { ...standIn.i18n, messages: {}, loadAndActivate: ({ locale }: { readonly locale: string }) => void (i18n.locale = locale) }
  return {
    ...standIn,
    i18n,
    setupI18n: () => {
      const catalogs: Record<string, Record<string, unknown>> = {}
      let active = ''
      return {
        load: (locale: string, messages: Record<string, unknown>) => void (catalogs[locale] = { ...catalogs[locale], ...messages }),
        activate: (locale: string) => void (active = locale),
        _: (source: string | { readonly id: string }) => {
          const text = catalogs[active]?.[typeof source === 'string' ? generateMessageId(source) : source.id]
          return Array.isArray(text) && text.every((part) => typeof part === 'string') ? text.join('') : source
        },
        get locale() {
          return active
        },
      }
    },
  }
})

const { createQueryClient } = await import('@/lib/queryClient')
const { MARKDOWN_RENDERERS } = await import('@/server/agent/markdown-response')
const { knownSitemapTypes, respondChildSitemap, sitemapPathOf, STUDIES_SITEMAP_PATH } = await import('@/server/sitemap/child-sitemaps')
const { routeTree } = await import('@/routeTree.gen')

const routerFor = (href: string) =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [href] }),
    context: { queryClient: createQueryClient() },
    parseSearch: parseRouterSearch,
    stringifySearch: stringifyAppSearch,
    isServer: true,
  })
function everyRoute(route: AnyRoute): AnyRoute[] {
  return [route, ...Object.values((route.children ?? {}) as Record<string, AnyRoute>).flatMap(everyRoute)]
}
routerFor('/')
/** What a record page's loader read, in place of its own read: every other loader runs, against an API that fails. */
let read: { readonly loader: string; readonly data: unknown } | null = null
const ROUTES = everyRoute(routeTree as unknown as AnyRoute).filter((route) => route.id !== '__root__')
for (const route of ROUTES) {
  // The page's own code: only what decides the answer and the head runs here.
  route.lazyFn = undefined
  route.options.component = undefined
  const { loader } = route.options
  route.options.loader = (input: unknown) => {
    const sample = read
    return sample !== null && sample.loader === route.id ? sample.data : loader?.(input)
  }
}
beforeEach(() => {
  read = null
  site.request = 'https://transparenta.eu/'
  delete site.env.VITE_SITE_URL
  vi.stubGlobal('fetch', async () => new Response('{"errors":[{"message":"down"}]}', { status: 500, headers: { 'content-type': 'application/json' } }))
})

const realWindow = globalThis.window
beforeAll(() => {
  // A server render has no window.
  Reflect.deleteProperty(globalThis, 'window')
})
afterAll(() => {
  Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
})

type Crumb = { readonly position: number; readonly name: string; readonly item: string }
/** Every BreadcrumbList of the page's structured data, on its own or inside the page's node. */
function breadcrumbsIn(html: string): Crumb[][] {
  const found: Crumb[][] = []
  const walk = (node: unknown): void => {
    if (typeof node !== 'object' || node === null) return
    if ((node as { '@type'?: unknown })['@type'] === 'BreadcrumbList') found.push((node as unknown as { itemListElement: Crumb[] }).itemListElement)
    Object.values(node).forEach(walk)
  }
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gsu)) walk(JSON.parse(json!))
  return found
}

/** The answer the server sends for `href`: where it leads, or the head of its page. */
async function serverAnswer(href: string) {
  const router = routerFor(href)
  await router.load()
  const result = router._serverResult
  if (result?.type === 'redirect') return { status: result.redirect.status, location: result.redirect.headers.get('Location') }
  const html = renderToString(
    <RouterContextProvider router={router}>
      <HeadContent />
    </RouterContextProvider>,
  )
  const all = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]!.replace(/&#x27;/gu, "'").replace(/&amp;/gu, '&'))
  return {
    status: result?.status,
    title: all(/<title>([^<]*)<\/title>/gu),
    description: all(/<meta name="description" content="([^"]*)"/gu),
    ogTitle: all(/<meta property="og:title" content="([^"]*)"/gu),
    ogLocale: all(/<meta property="og:locale" content="([^"]*)"/gu),
    robots: all(/<meta name="robots" content="([^"]*)"/gu),
    canonical: all(/<link rel="canonical" href="([^"]*)"/gu),
    languages: all(/<link rel="alternate" hrefLang="([^"]*)"/giu),
    pair: [...html.matchAll(/<link rel="alternate" hrefLang="([^"]*)" href="([^"]*)"/giu)].map(([, language, href]) => `${language} ${href}`),
    crumbs: breadcrumbsIn(html),
    markdown: all(/<link rel="alternate" type="text\/markdown" href="([^"]*)"/gu),
    html,
  }
}

const SITE = 'https://transparenta.eu'
/** The same page in English: `lang=en`, or the language of its path. */
const english = (href: string) => (href.startsWith('/ro/') ? href.replace(/^\/ro\//u, '/en/') : `${href}${href.includes('?') ? '&' : '?'}lang=en`)

describe('an address that is almost one of ours', () => {
  it('is not found under a language the lessons do not have', async () => {
    for (const path of ['/fr/learning', '/fr/learning/budget-basics', '/EN/learning']) expect(await serverAnswer(path), path).toMatchObject({ status: 404 })
    for (const path of ['/ro/learning', '/en/learning']) expect(await serverAnswer(path), path).toMatchObject({ status: 200 })
  })

  it('keeps what an old NGO address wrote encoded: a question mark in a name does not start a query', async () => {
    expect(await serverAnswer('/ong/registry/12%3Fpart%3D1?lang=en')).toEqual({ status: 301, location: '/ngos/registry/12%3Fpart%3D1?lang=en' })
  })
})

describe('an address with a key named constructor', () => {
  it.each(['/', '/public-institutions', '/legislation'])('%s answers as without it', async (path) => {
    expect(await serverAnswer(`${path}?constructor=null`)).toMatchObject({ status: 200, title: ((await serverAnswer(path)) as { readonly title: unknown }).title })
  })
})

describe('a ranking of institutions at an address with a value it cannot read', () => {
  it.each(['/public-institutions', '/entity-analytics'])('%s answers with one move to the address without it, and then with the page', async (path) => {
    for (const [query, clean] of [['?page=abc&lang=en', '?lang=en'], ['?view=zz', ''], ['?filter=%7B%22account_category%22%3A', '']]) {
      const { status, location } = (await serverAnswer(`${path}${query}`)) as { readonly status: number; readonly location?: string | null }
      expect({ status, location }, query).toEqual({ status: 307, location: `${path}${clean}` })
      expect(await serverAnswer(location!)).toMatchObject({ status: 200 })
    }
  })
})

describe('the site’s address in a head', () => {
  // The render Cloudflare may share is rebuilt from its address alone, without the header that says it came over https.
  it.each(['/', '/?lang=en', '/public-institutions', '/entity-analytics'])('%s on the site’s own host is https, with no address configured', async (href) => {
    const answer = await serverAnswer(href)
    site.request = 'http://transparenta.eu/'
    expect(await serverAnswer(href)).toMatchObject({ canonical: answer.canonical, pair: answer.pair, markdown: answer.markdown })
    expect(answer.canonical![0]).toMatch(/^https:\/\/transparenta\.eu/u)
  })

  it('on another host it is the configured one, else the request’s own', async () => {
    site.request = 'http://localhost:3000/'
    expect(await serverAnswer('/')).toMatchObject({ canonical: ['http://localhost:3000'] })
    site.env.VITE_SITE_URL = 'https://configured.example'
    expect(await serverAnswer('/')).toMatchObject({ canonical: ['https://configured.example'] })
  })
})

/** `address`: `own` is one address per language; `romanian` is one address, for a page written in Romanian only. */
const INDEXED = [
  {
    path: '/privacy',
    address: 'own',
    ro: ['Politica de confidențialitate', 'Ce date personale prelucrează Transparenta.eu, în ce scop, cât timp le păstrează, cui le transmite și ce drepturi aveți.'],
    en: ['Privacy policy', 'What personal data Transparenta.eu processes, why, how long it keeps the data, who receives it and what rights you have.'],
  },
  {
    path: '/cookie-policy',
    address: 'own',
    ro: ['Politica privind cookie-urile', 'Ce cookie-uri și ce date păstrate în browser folosește Transparenta.eu: care sunt necesare, care sunt opționale și cum vă schimbați alegerea.'],
    en: ['Cookie policy', 'The cookies and the browser storage Transparenta.eu uses: which are necessary, which are optional and how to change your choice.'],
  },
  {
    path: '/terms',
    address: 'own',
    ro: ['Termeni de utilizare', 'Regulile de folosire a platformei Transparenta.eu: conturi, forum, funcții cu AI, citarea sursei și preluarea datelor.'],
    en: ['Terms of use', 'The rules for using Transparenta.eu: accounts, the forum, AI features, crediting the source and reusing the data.'],
  },
  {
    path: '/achizitii/metodologie',
    address: 'romanian',
    ro: ['Cum citim banii din achizițiile publice', 'Valoare atribuită, valoare estimată, plafon de acord-cadru, contracte subsecvente, acte adiționale: ce arată fiecare sumă și de ce nu se adună.'],
    en: ['How we read the money in public procurement', 'Awarded value, estimate, framework ceiling, call-off contracts, amendments: what each amount shows and why they are not added up. In Romanian.'],
  },
  {
    path: '/research/employees-data',
    address: 'romanian',
    ro: ['Personalul din primării și consilii județene', 'Tabel cu posturile ocupate, plafonul legal, angajații la 1.000 de locuitori și cheltuielile din 2024 pentru fiecare primărie și consiliu județean.'],
    en: ['Staff in town halls and county councils', 'Table of filled posts, legal limits, staff per 1,000 residents and 2024 spending for each town hall and county council. In Romanian.'],
  },
] as const

describe('a page kept in search names itself and its own address', () => {
  it.each(INDEXED.flatMap((page) => (['ro', 'en'] as const).map((locale) => ({ ...page, locale, href: locale === 'en' ? `${page.path}?lang=en` : page.path }))))(
    '$href',
    async (page) => {
      const { path, href, address } = page
      const [title, description] = page[page.locale]
      expect(description.length).toBeLessThanOrEqual(160)
      expect(await serverAnswer(href)).toMatchObject({
        status: 200,
        title: [`${title} — Transparenta.eu`],
        description: [description],
        ogTitle: [`${title} — Transparenta.eu`],
        robots: ['index,follow'],
        canonical: [`${SITE}${address === 'own' ? href : path}`],
      })
    },
  )

  it('no other search parameter enters the address', async () => {
    expect(await serverAnswer('/research/employees-data?view=table')).toMatchObject({ canonical: [`${SITE}/research/employees-data`] })
    expect(await serverAnswer('/terms?utm_source=x&lang=en')).toMatchObject({ canonical: [`${SITE}/terms?lang=en`] })
  })
})

/**
 * A chat behind a sign-in, a filtered view of a tool, and the PNRR records: the head says what kind of page it is, for
 * every record alike. Those are kept out of search until the server reads the record (PNRR-001).
 */
const NOT_INDEXED = [
  {
    path: '/agent',
    ro: ['Agentul Transparenta', 'Autentifică-te pentru a discuta cu agentul despre datele publice din România.'],
    en: ['Transparenta Agent', 'Sign in to chat with the agent about Romanian public data.'],
  },
  {
    path: '/budget-explorer?view=treemap',
    ro: ['Exploratorul bugetului național', 'Veniturile și cheltuielile publice pe sectoare bugetare, după clasificația funcțională sau economică, pentru perioada aleasă.'],
    en: ['National budget explorer', 'Public revenue and spending by budget sector, by functional or economic classification, for the chosen period.'],
  },
  {
    path: '/pnrr/organizatii/4270740',
    key: '4270740',
    ro: ['Beneficiar PNRR', 'Proiectele unui beneficiar din Planul Național de Redresare și Reziliență (PNRR), așa cum le raportează MIPE.'],
    en: ['PNRR beneficiary', 'The projects of one beneficiary of the National Recovery and Resilience Plan (PNRR), as reported by MIPE.'],
  },
  {
    path: '/pnrr/proiecte/pnrr-project-v1%3Aexemplu',
    key: 'exemplu',
    ro: ['Proiect PNRR', 'Valoarea, stadiul și datele unui proiect din Planul Național de Redresare și Reziliență (PNRR), așa cum le raportează MIPE.'],
    en: ['PNRR project', 'The value, stage and dates of a project in the National Recovery and Resilience Plan (PNRR), as reported by MIPE.'],
  },
] as const

describe('a page kept out of search says what kind of page it is', () => {
  it.each(NOT_INDEXED.flatMap((page) => (['ro', 'en'] as const).map((locale) => ({ ...page, locale, href: locale === 'en' ? english(page.path) : page.path }))))(
    '$href',
    async (page) => {
      const [title, description] = page[page.locale]
      const answer = await serverAnswer(page.href)
      expect(answer).toMatchObject({
        status: 200,
        title: [`${title} — Transparenta.eu`],
        description: [description],
        ogTitle: [`${title} — Transparenta.eu`],
        ogLocale: [page.locale === 'en' ? 'en_US' : 'ro_RO'],
        robots: ['noindex,follow'],
        canonical: [],
        languages: [],
      })
      if ('key' in page) expect(answer.html).not.toContain(page.key)
    },
  )
})

describe('the campaign’s pages of a city hall', () => {
  const hall = '/primarie/4305857/buget'

  it('a module and a step are named by their own title, and kept out of search as the hub is', async () => {
    expect(await serverAnswer(`${hall}/provocari/budget-basics`)).toMatchObject({ status: 200, title: ['Bazele bugetului local — Cu ochii pe bugetele locale | Transparenta.eu'], robots: ['noindex,follow'], crumbs: [] })
    expect(await serverAnswer(`${hall}/provocari/budget-basics?lang=en`)).toMatchObject({ title: ['Budget Basics — Eyes on Local Budgets | Transparenta.eu'], robots: ['noindex,follow'] })
    const { href, data } = SAMPLES['/primarie/$cui/buget/provocari/$moduleSlug/$challengeSlug/$stepSlug']!
    read = { loader: '/primarie/$cui/buget/provocari/$moduleSlug/$challengeSlug/$stepSlug', data }
    expect(await serverAnswer(href)).toMatchObject({ status: 200, title: ['Ce este bugetul local? — Cu ochii pe bugetele locale | Transparenta.eu'], robots: ['noindex,follow'] })
    expect(await serverAnswer(`${hall}/calendar`)).toMatchObject({ status: 200, robots: ['noindex,follow'] })
  })

  it.each(['4305857', 'RO4305857'])('%s, a city hall, has its pages', async (cui) => {
    expect(await serverAnswer(`/primarie/${cui}/buget/calendar`)).toMatchObject({ status: 200 })
  })

  it.each(['/primarie/abc/buget/calendar', '/primarie/999999999/buget', '/primarie/999999999/buget/provocari/budget-basics', '/primarie/999999999/buget/resurse'])('%s, a city hall that does not exist, is a 404', async (href) => {
    expect(await serverAnswer(href)).toMatchObject({ status: 404, title: ['Transparenta.eu'], canonical: [] })
  })
})

/** The PNRR addresses that only ever opened a view of the dashboard. */
const PNRR_VIEWS = [
  ['/pnrr/judete', 'map'],
  ['/pnrr/judete/127', 'map'],
  ['/pnrr/organizatii', 'beneficiaries'],
  ['/pnrr/proiecte', 'projects'],
  ['/pnrr/surse', 'overview'],
  ['/pnrr/verificare', 'anomalies'],
] as const

/** Queries the old list pages refused: once the server answers, a search that throws is a 500. */
const BAD_QUERIES = [
  '?role=x',
  `?q=${'x'.repeat(201)}`,
  '?q=a&q=b',
  '?role=applicant&role=winner',
  '?role=%5B%22x%22%5D',
  '?first=x&from=2026-07-27&to=2026-07-26',
  '?from=2026-02-30',
  '?beneficiaryCui=x&countySiruta=x',
  '?beneficiaryCui=11054529&beneficiaryCui=4270740',
  // An object that cannot be written as text.
  '?beneficiaryCui=%7B%22toString%22%3A1%7D',
]

describe('an address that only opens a view of the PNRR dashboard', () => {
  it.each(PNRR_VIEWS)('%s is a permanent redirect to the view %s', async (path, view) => {
    expect(await serverAnswer(path)).toEqual({ status: 301, location: `/pnrr?view=${view}` })
  })

  it.each(PNRR_VIEWS)('%s keeps the language of the address, and nothing else of it', async (path, view) => {
    expect(await serverAnswer(`${path}?lang=en&utm_source=x`)).toEqual({ status: 301, location: `/pnrr?view=${view}&lang=en` })
    expect(await serverAnswer(`${path}?lang=en&lang=ro`)).toEqual({ status: 301, location: `/pnrr?view=${view}` })
  })

  it.each(PNRR_VIEWS)('%s with a query it cannot read is the redirect, never an error', async (path, view) => {
    for (const query of BAD_QUERIES) expect(await serverAnswer(`${path}${query}`), query).toEqual({ status: 301, location: `/pnrr?view=${view}` })
  })

  it('/pnrr/proiecte keeps the one filter the dashboard shares, a CUI', async () => {
    // As the router writes a text made of digits.
    const location = '/pnrr?view=projects&beneficiaryCui=%2211054529%22'
    expect(await serverAnswer('/pnrr/proiecte?beneficiaryCui=11054529')).toEqual({ status: 301, location })
    expect(await serverAnswer('/pnrr/proiecte?beneficiaryCui=RO11054529&status=x')).toEqual({ status: 301, location })
    // Thirteen digits are no CUI.
    expect(await serverAnswer('/pnrr/proiecte?beneficiaryCui=1111111111111')).toEqual({ status: 301, location: '/pnrr?view=projects' })
  })

  it.each(['/pnrr', ...PNRR_VIEWS.map(([, view]) => `/pnrr?view=${view}`)])('%s, the section, stays in search', async (path) => {
    expect(await serverAnswer(path)).toMatchObject({ status: 200, robots: ['index,follow'], canonical: [`${SITE}/pnrr`] })
  })

  it('/pnrr with a value it cannot read leads to the section without it, never to an error', async () => {
    expect(await serverAnswer('/pnrr?view=bogus')).toEqual({ status: 307, location: '/pnrr' })
    expect(await serverAnswer('/pnrr?view=bogus&search=drum&lang=en')).toEqual({ status: 307, location: '/pnrr?search=drum&lang=en' })
    for (const query of ['?view=bogus', '?view=projects&view=map', '?page=x&sortBy=x&fundingSources=x', ...BAD_QUERIES]) {
      const answer = await serverAnswer(`/pnrr${query}`)
      expect(answer.location === undefined ? answer : await serverAnswer(answer.location!), query).toMatchObject({ status: 200, robots: ['index,follow'], canonical: [`${SITE}/pnrr`] })
    }
  })

  it('a county that is no SIRUTA code is a 404 under the site’s own head', async () => {
    const answer = await serverAnswer('/pnrr/judete/nu-e-siruta')
    expect(answer).toMatchObject({ status: 404, title: ['Transparenta.eu'], canonical: [] })
    expect(answer.html).not.toContain('nu-e-siruta')
  })
})

/**
 * The sweep: every route the site has. A page that may be in a search engine names itself, itself alone, and its
 * English twin; a record says where it stands. A new route is swept too: it names itself, is kept out of search, or has
 * its line and its reason below.
 */

/** Not served to a visitor of the site: a 404 in production. */
const NOT_SERVED: Readonly<Record<string, string>> = {
  '/achizitii/contracte/$id': 'PROC-001: hidden record page',
  '/achizitii/proceduri/$id': 'PROC-001: hidden record page',
  '/procurement/contracts/$id': 'PROC-001: hidden record page',
  '/procurement/procedures/$id': 'PROC-001: hidden record page',
  '/investitii-publice/': 'not released',
  '/investitii-publice/cautare': 'not released',
  '/investitii-publice/judete/$countyCode': 'not released',
  '/investitii-publice/localitati/$siruta': 'not released',
  '/investitii-publice/obiective/$id': 'not released',
  '/test-error': 'local only',
  '/share/$code': 'a short link: it leads on once the API knows it',
}

/**
 * In search, in both languages: the sections, and every kind of record that is open. A page that says `noindex`, or leads
 * elsewhere, by mistake is missed here first.
 */
const IN_SEARCH = [
  '/', '/map', '/entity-analytics', '/public-institutions', '/entities/$cui', '/charts/',
  '/national-budget/', '/national-budget/analytics', '/national-budget/2027/proiect',
  '/classifications/economic/', '/classifications/economic/$code', '/classifications/functional/', '/classifications/functional/$code',
  '/procurement/', '/procurement/analytics', '/procurement/contract-awards/$id', '/procurement/institutions/$cui', '/procurement/suppliers/$cui', '/achizitii/metodologie',
  '/pnrr',
  '/companies/', '/companies/analytics', '/companies/$cui',
  '/public-enterprises/', '/public-enterprises/$cui', '/public-enterprises/authorities/$cui',
  '/ngos/', '/ngos/$cui', '/ngos/registry/$number',
  '/legislation/', '/legislation/analytics', '/legislation/changes', '/legislation/search', '/legislation/acts/$actId',
  '/justice/', '/justice/analytics', '/justice/echr', '/justice/courts/$code',
  '/alegeri/', '/alegeri/analize', '/alegeri/$electionKey', '/alegeri/contest/$contestKey', '/alegeri/loc/$siruta',
  '/parlament/', '/parlament/voturi/', '/parlament/proiecte/', '/parlament/grupuri/', '/parlament/comisii/', '/parlament/agenda/', '/parlament/stenograme/',
  '/parlament/voturi/$chamber/$voteId', '/parlament/proiecte/$billId/', '/parlament/membri/$memberId/', '/parlament/grupuri/$groupId', '/parlament/comisii/$committeeKey', '/parlament/agenda/$agendaKey', '/parlament/stenograme/sedinte/$sessionKey',
  '/ins/', '/ins/comparatii/', '/ins/seturi/', '/ins/seturi/$cod', '/ins/teritorii/$siruta',
  '/studii/', '/studii/$slug/', '/studii/$slug/demografie', '/studii/$slug/editii', '/studii/$slug/metodologie', '/studii/$slug/play', '/studii/$slug/sinteza',
  '/$lang/learning/$pathId/', '/$lang/learning/$pathId/$moduleId/$lessonId', '/maps/public/$mapId', '/research/employees-data',
  '/provocare', '/provocare_/termeni-si-conditii', '/connect/mcp', '/privacy', '/terms', '/cookie-policy',
  // Closed for now: in search again with its switch.
  ...(PURCHASE_RECORDS_IN_SEARCH ? ['/procurement/direct-acquisitions/$id'] : []),
]

/** An address that only leads elsewhere, and the page it leads to. */
const REDIRECTS: Readonly<Record<string, string>> = {
  '/achizitii/': '/procurement/',
  '/achizitii/achizitii-directe/$id': '/procurement/direct-acquisitions/$id',
  '/achizitii/cautare': '/procurement/analytics',
  '/achizitii/cpv/$code': '/procurement/analytics',
  '/admin/campaigns/$campaignKey/entities': '/admin/campaigns/$campaignKey/entities',
  '/admin/campaigns/$campaignKey/entities/$entityCui': '/admin/campaigns/$campaignKey/entities/$entityCui',
  '/admin/campaigns/$campaignKey/notifications': '/admin/campaigns/$campaignKey/notifications',
  '/admin/campaigns/$campaignKey/user-interactions': '/admin/campaigns/$campaignKey/user-interactions',
  '/admin/campaigns/$campaignKey/users': '/admin/campaigns/$campaignKey/users',
  '/admin/campaigns/$campaignKey/users/$userId': '/admin/campaigns/$campaignKey/users/$userId',
  '/alegeri/loc/': '/alegeri/',
  '/alerts/$alertId/': '/alerts/$alertId/',
  '/alerts/new': '/alerts/new',
  '/budget-explorer': '/national-budget/',
  '/buget-national-2026': '/national-budget/',
  '/bugete-locale-2026': '/provocare',
  '/bugete-locale-2026/termeni-si-conditii': '/provocare',
  '/charts/$chartId/': '/charts/$chartId/',
  '/charts/new': '/charts/$chartId/',
  '/companies/search': '/companies/',
  '/entities/': '/public-institutions',
  '/intreprinderi-publice/': '/public-enterprises/',
  '/intreprinderi-publice/$cui': '/public-enterprises/$cui',
  '/justitie/': '/justice/',
  '/justitie/$': '/justice/',
  '/legislation/acts/': '/legislation/search',
  '/legislation/acts/$actId_/text': '/legislation/acts/$actId',
  '/legislation/gazette': '/legislation/',
  '/legislation/guide': '/legislation/',
  '/ong': '/ngos/',
  '/ong_/$': '/ngos/$cui',
  '/parlament/membri/': '/parlament/grupuri/',
  '/pnrr_/judete': '/pnrr',
  '/pnrr_/judete_/$countySiruta': '/pnrr',
  '/pnrr_/organizatii': '/pnrr',
  '/pnrr_/proiecte': '/pnrr',
  '/pnrr_/surse': '/pnrr',
  '/pnrr_/verificare': '/pnrr',
  '/procurement/categories/$code': '/procurement/analytics',
  '/procurement/search': '/procurement/analytics',
  '/public-enterprises/authorities/': '/public-enterprises/',
  '/studies/$': '/studii/$slug/',
  '/studii/$slug/exploreaza': '/studii/$slug/play',
}

/** In search without a pair of languages. */
const ROMANIAN_ONLY = 'written in Romanian only'
const ROMANIAN_STUDY = 'written in Romanian: its English address is kept out of search (study-head.test.ts)'
const NO_PAIR: Readonly<Record<string, string>> = {
  '/achizitii/metodologie': ROMANIAN_ONLY,
  '/research/employees-data': ROMANIAN_ONLY,
  '/provocare_/termeni-si-conditii': ROMANIAN_ONLY,
  '/entity-analytics': 'gives its place to /public-institutions (owner, 25 November 2026)',
  '/studii/$slug/': ROMANIAN_STUDY,
  '/studii/$slug/demografie': ROMANIAN_STUDY,
  '/studii/$slug/editii': ROMANIAN_STUDY,
  '/studii/$slug/metodologie': ROMANIAN_STUDY,
  '/studii/$slug/play': ROMANIAN_STUDY,
  '/studii/$slug/sinteza': ROMANIAN_STUDY,
}

/** A record without a breadcrumb. */
const NO_CRUMBS: Readonly<Record<string, string>> = {
  '/maps/public/$mapId': 'no page above it is in search',
  '/$lang/learning/$pathId/': 'the hub above it is kept out of search',
}

/** Kept out of search and still naming an address, its own: any other such page names none. */
const NAMES_ITSELF: Readonly<Record<string, string>> = {
  '/cookies': 'the way back in its address is no page of its own',
  '/entities/group/': 'its draft is in the address (owner, 5 December 2026)',
  '/entities/group/$cuis': 'one address per group (owner, 5 December 2026)',
  '/justice/cases/$code/$': 'GSC-001 T21',
}

/** The page another page names as its canonical. */
const CANONICAL: Readonly<Record<string, string>> = { '/entity-analytics': '/public-institutions' }

type Sample = {
  readonly href: string
  /** What its loader read (in the page's language), and the route it belongs to where that is a layout above the page. */
  readonly data?: unknown
  readonly loader?: string
  /** In Romanian. */
  readonly crumbs?: string
}
const parliament = (id: string, facts: Record<string, unknown>) => ({ loader: `/parlament/${id}`, data: { status: 'found', facts } })
const CITY_HALL = { entityPageBootstrap: { loaderPayload: { entitySeoSnapshot: { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA', countyName: 'CLUJ', filterContext: { year: 2025, currency: 'RON' } } } } }
const LESSON = { title: { ro: 'Ce este bugetul local?', en: 'What Is the Local Budget?' }, description: { ro: 'Despre buget.', en: 'About the budget.' } }
const ELECTION = { key: 'ro:local:2024', family: 'local', year: 2024, occurrences: [{ occurrenceKey: 'x', ballotDate: '2024-06-09', kind: 'general' }] }
const SEO_LAW = {
  actId: '105735', citation: 'Decizia nr. 12/2020', actType: 'decizie', actYear: 2020, issuerSlug: null, issuerNamed: false, status: null, entryIntoForce: null,
  publication: null, portalUrl: null, aiDescription: null, knownAs: null, subject: null, indexable: true,
}

/** An address for each route with a parameter, what the API says of the record, and the trail its page shows. */
const SAMPLES: Readonly<Record<string, Sample>> = {
  '/eurostat_/$code': { href: '/eurostat/UNE_RT_A', data: { title: 'Șomajul după sex și vârstă – date anuale' } },
  '/$lang/learning/': { href: '/ro/learning' },
  '/$lang/learning/onboarding': { href: '/ro/learning/onboarding' },
  '/$lang/learning/certificates/$id': { href: '/ro/learning/certificates/1' },
  '/$lang/learning/$pathId/': { href: '/ro/learning/budget-basics' },
  '/$lang/learning/$pathId/$moduleId/$lessonId': {
    href: '/ro/learning/local-budgets-guide/revenue-sources/types-of-revenue',
    data: (lang: string) => ({ facts: { kind: 'lesson', lang, title: 'Tipuri de venituri', moduleTitle: 'Surse', pathTitle: 'Ghid', homePathTitle: 'Ghid', description: 'x', home: { pathId: 'local-budgets-guide', moduleId: 'revenue-sources', lessonId: 'types-of-revenue' }, languages: ['ro', 'en'] } }),
    crumbs: 'Ghid > Tipuri de venituri',
  },
  '/achizitii/achizitii-directe/$id': { href: '/achizitii/achizitii-directe/1' },
  '/achizitii/contracte/$id': { href: '/achizitii/contracte/1' },
  '/achizitii/cpv/$code': { href: '/achizitii/cpv/45' },
  '/achizitii/proceduri/$id': { href: '/achizitii/proceduri/1' },
  '/admin/campaigns/$campaignKey/': { href: '/admin/campaigns/buget' },
  '/admin/campaigns/$campaignKey/analytics': { href: '/admin/campaigns/buget/analytics' },
  '/admin/campaigns/$campaignKey/entities': { href: '/admin/campaigns/buget/entities' },
  '/admin/campaigns/$campaignKey/users': { href: '/admin/campaigns/buget/users' },
  '/admin/campaigns/$campaignKey/entities/$entityCui': { href: '/admin/campaigns/buget/entities/1' },
  '/admin/campaigns/$campaignKey/notifications': { href: '/admin/campaigns/buget/notifications' },
  '/admin/campaigns/$campaignKey/user-interactions': { href: '/admin/campaigns/buget/user-interactions' },
  '/admin/campaigns/$campaignKey/users/$userId': { href: '/admin/campaigns/buget/users/1' },
  '/alegeri/$electionKey': { href: '/alegeri/ro%3Alocal%3A2024', data: { electionKey: 'ro:local:2024', event: ELECTION }, crumbs: 'Acasă > Alegeri > Alegeri locale 2024' },
  '/alegeri/contest/$contestKey': {
    href: '/alegeri/contest/ro%3Alocal%3A2024%3A2024-06-09%3Amayor%3Auat%3A54975',
    data: {
      contestKey: 'ro:local:2024:2024-06-09:mayor:uat:54975',
      contest: { office: 'mayor', eventKey: 'ro:local:2024', jurisdiction: { placeType: 'uat', placeKey: 'uat:54975', name: 'MUNICIPIUL CLUJ-NAPOCA', countyName: 'CLUJ' } },
      event: ELECTION,
    },
    crumbs: 'Acasă > Alegeri > Alegeri locale 2024 > Municipiul Cluj-Napoca · Primar',
  },
  '/alegeri/loc/$siruta': { href: '/alegeri/loc/54975', data: { siruta: '54975', identity: { name: 'MUNICIPIUL CLUJ-NAPOCA', countyCode: 'CJ', shape: 'uat' } }, crumbs: 'Acasă > Alegeri > Municipiul Cluj-Napoca' },
  '/alerts/$alertId/': { href: '/alerts/1' },
  '/certificates/$id': { href: '/certificates/1' },
  '/charts/$chartId/': { href: '/charts/1' },
  '/classifications/economic/$code': { href: '/classifications/economic/10.01', crumbs: 'Toate clasificările > 10 - Cheltuieli de personal > 10.01 - Cheltuieli salariale in bani' },
  '/classifications/functional/$code': { href: '/classifications/functional/65.02', crumbs: 'Toate clasificările > 65 - Învățământ > 65.02 - Servicii publice descentralizate' },
  '/companies/$cui': { href: '/companies/1590082', data: { cui: '1590082', seo: { cui: '1590082', name: 'Exemplu SA', legalName: 'Exemplu SA', open: true } }, crumbs: 'Acasă > Firme > Exemplu SA' },
  '/development/$': { href: '/development/x' },
  '/entities/$cui': {
    href: '/entities/4305857',
    data: CITY_HALL,
    crumbs: 'Acasă > Municipiul Cluj-Napoca',
  },
  '/entities/group/$cuis': { href: '/entities/group/4267117-4305857' },
  '/ins/seturi/$cod': {
    href: '/ins/seturi/POP107D',
    data: { scopeKey: 'x', failed: false, tier0: { dataset: { code: 'POP107D', name_ro: 'Populația după domiciliu', name_en: 'Population by domicile', definition_ro: 'Persoanele cu domiciliul în țară.' } } },
    crumbs: 'Statistici INS > Seturi de date INS > Populația după domiciliu',
  },
  '/ins/teritorii/$siruta': {
    href: '/ins/teritorii/54975',
    data: { failed: false, hub: { identity: { siruta: '54975', name: 'MUNICIPIUL CLUJ-NAPOCA', countyName: 'Cluj' } } },
    crumbs: 'Statistici INS > Cluj-Napoca',
  },
  '/intreprinderi-publice/$cui': { href: '/intreprinderi-publice/1590082' },
  '/investitii-publice/judete/$countyCode': { href: '/investitii-publice/judete/CJ' },
  '/investitii-publice/localitati/$siruta': { href: '/investitii-publice/localitati/54975' },
  '/investitii-publice/obiective/$id': { href: '/investitii-publice/obiective/1' },
  '/justice/cases/$code/$': { href: '/justice/cases/JudecatoriaBUFTEA/1/94/2024' },
  '/justice/courts/$code': { href: '/justice/courts/JudecatoriaBUFTEA', crumbs: 'Justiție > Judecătoria Buftea' },
  '/justitie/$': { href: '/justitie/x' },
  '/legislation/acts/$actId': { href: '/legislation/acts/105735', data: { act: {}, seo: SEO_LAW }, crumbs: 'Acasă > Legislație > Decizia nr. 12/2020' },
  '/legislation/acts/$actId_/text': { href: '/legislation/acts/105735/text' },
  '/maps/datasets/$datasetId': { href: '/maps/datasets/1' },
  '/maps/datasets/public/$publicId': { href: '/maps/datasets/public/1' },
  '/maps/editor/$mapId': { href: '/maps/editor/1' },
  '/maps/public/$mapId': { href: '/maps/public/73dyMJXG1FLg', data: { head: { title: 'Harta mea', description: 'O hartă.' } } },
  '/ngos/$cui': { href: '/ngos/30339344', data: { organization: FUNKY, statementsRead: { status: 'failed' } }, crumbs: 'ONG-uri > Funky Citizens' },
  '/ngos/registry/$number': { href: '/ngos/registry/1471-A-2012', data: { read: { status: 'resolved', organization: { ...FUNKY, cui: null } } }, crumbs: 'ONG-uri > Funky Citizens' },
  '/ong_/$': { href: '/ong/x' },
  ...Object.fromEntries(['', 'alegeri', 'contact', 'initiative', 'interese', 'interventii', 'intrebari', 'portret', 'voturi'].map((tab) => [
    `/parlament/membri/$memberId/${tab}`,
    {
      href: `/parlament/membri/2%3A2024%3A302${tab && `/${tab}`}`,
      ...parliament('membri/$memberId', { kind: 'member', path: '/parlament/membri/2%3A2024%3A302', name: 'Exemplu Exemplescu', chamber: 'camera', group: 'X', county: null, term: '2024' }),
      ...(tab === '' ? { crumbs: 'Acasă > Parlament > Parlamentari > Exemplu Exemplescu, deputat, legislatura 2024' } : {}),
    },
  ])),
  ...Object.fromEntries(['', 'documente', 'etape', 'voturi'].map((tab) => [
    `/parlament/proiecte/$billId/${tab}`,
    {
      href: `/parlament/proiecte/23604${tab && `/${tab}`}`,
      ...parliament('proiecte/$billId', { kind: 'bill', path: '/parlament/proiecte/23604', number: 'PL-x 690/2026', title: 'Proiect de lege', summary: null, status: null }),
      ...(tab === '' ? { crumbs: 'Acasă > Parlament > Proiecte > PL-x 690/2026' } : {}),
    },
  ])),
  '/parlament/voturi/$chamber/$voteId': {
    href: '/parlament/voturi/camera/cdep%3A37554',
    ...parliament('voturi/$chamber/$voteId', { kind: 'vote', path: '/parlament/voturi/camera/cdep%3A37554', chamber: 'camera', title: 'Vot final', heldAt: '2026-12-09', outcome: 'adoptat', votesFor: 2, votesAgainst: 1, abstentions: null }),
    crumbs: 'Acasă > Parlament > Voturi > Vot: Vot final (9 decembrie 2026)',
  },
  '/parlament/grupuri/$groupId': { href: '/parlament/grupuri/psd-camera', ...parliament('grupuri/$groupId', { kind: 'group', path: '/parlament/grupuri/psd-camera', name: 'PSD', chamber: 'camera', members: 86 }), crumbs: 'Parlament > Grupuri > PSD — Camera Deputaților' },
  '/parlament/comisii/$committeeKey': {
    href: '/parlament/comisii/cdep%3A2%3A2024%3A13',
    ...parliament('comisii/$committeeKey', { kind: 'committee', path: '/parlament/comisii/cdep%3A2%3A2024%3A13', name: 'Comisia juridică', chamber: 'camera', legislature: '2024' }),
    crumbs: 'Parlament > Comisii > Comisia juridică — Camera Deputaților, legislatura 2024',
  },
  '/parlament/agenda/$agendaKey': {
    href: '/parlament/agenda/x',
    ...parliament('agenda/$agendaKey', { kind: 'agenda', path: '/parlament/agenda/x', title: 'Ordinea de zi din 14 decembrie', chamber: 'camera', date: '2026-12-14', items: 3, bills: 2 }),
    crumbs: 'Acasă > Parlament > Ordinea de zi > Ordinea de zi din 14 decembrie — Camera Deputaților',
  },
  '/parlament/stenograme/sedinte/$sessionKey': {
    href: '/parlament/stenograme/sedinte/cdep%3A8734',
    ...parliament('stenograme/sedinte/$sessionKey', { kind: 'sitting', path: '/parlament/stenograme/sedinte/cdep%3A8734', chamber: 'camera_deputatilor', date: '2024-05-14', speeches: 3, speakers: 2, transcribed: true }),
    crumbs: 'Acasă > Parlament > Stenograme > Stenograma: Ședința Camerei Deputaților din 14 mai 2024',
  },
  '/parlament/stenograme/$speechKey': { href: '/parlament/stenograme/1', data: { status: 'unlisted' } },
  '/pnrr_/judete_/$countySiruta': { href: '/pnrr/judete/127' },
  '/pnrr_/organizatii_/$cui': { href: '/pnrr/organizatii/4270740' },
  '/pnrr_/proiecte_/$projectKey': { href: '/pnrr/proiecte/x' },
  '/primarie/$cui/': { href: '/primarie/4305857', data: CITY_HALL },
  '/primarie/$cui/buget/': { href: '/primarie/4305857/buget' },
  '/primarie/$cui/buget/calendar': { href: '/primarie/4305857/buget/calendar' },
  '/primarie/$cui/buget/resurse': { href: '/primarie/4305857/buget/resurse' },
  '/primarie/$cui/buget/provocari/': { href: '/primarie/4305857/buget/provocari' },
  '/primarie/$cui/buget/provocari/$moduleSlug/': { href: '/primarie/4305857/buget/provocari/budget-basics' },
  '/primarie/$cui/buget/provocari/$moduleSlug/$challengeSlug/$stepSlug': {
    href: '/primarie/4305857/buget/provocari/budget-basics/understand-budget/01-what-is-the-local-budget',
    data: { lesson: LESSON },
  },
  '/procurement/categories/$code': { href: '/procurement/categories/45' },
  '/procurement/contract-awards/$id': {
    href: '/procurement/contract-awards/elicitatie_api_pub%3Aca%3A1%3A2',
    data: { read: { kind: 'found', award: { title: 'Un drum', buyer: { kind: 'company', authority: true, name: 'COMUNA EXEMPLU', code: '4305857' } } } },
    crumbs: 'Achiziții publice > Comuna Exemplu > Un drum',
  },
  '/procurement/contract-awards/winners/$cui': { href: '/procurement/contract-awards/winners/1590082' },
  '/procurement/contracts/$id': { href: '/procurement/contracts/1' },
  '/procurement/direct-acquisitions/$id': { href: '/procurement/direct-acquisitions/137738531', data: { purchase: { title: 'Flori', authority: { name: 'Comuna Exemplu' }, supplier: {}, withheldText: {} } }, ...(PURCHASE_RECORDS_IN_SEARCH ? { crumbs: 'Achiziții publice > Flori' } : {}) },
  '/procurement/institutions/$cui': { href: '/procurement/institutions/4305857', data: { profile: { identity: { name: 'Comuna Exemplu' }, awards: { count: null }, directYears: [], awardYears: [] } }, crumbs: 'Achiziții publice > Comuna Exemplu' },
  '/procurement/procedures/$id': { href: '/procurement/procedures/1' },
  '/procurement/suppliers/$cui': { href: '/procurement/suppliers/1590082', data: { awarded: true, profile: { name: 'Exemplu SA', directYears: [], years: [] } }, crumbs: 'Achiziții publice > Exemplu SA' },
  '/public-enterprises/$cui': { href: '/public-enterprises/1590082', data: { cui: '1590082', complete: true, seo: { cui: '1590082', name: 'Exemplu SA', authority: null, authoritySource: null, historical: false } }, crumbs: 'Întreprinderi publice > Exemplu SA' },
  '/public-enterprises/authorities/$cui': { href: '/public-enterprises/authorities/4305857', data: { seo: { cui: '4305857', name: 'Primăria Exemplu', listed: 1, announcedOnly: 0, year: 2025 } }, crumbs: 'Întreprinderi publice > Primăria Exemplu' },
  '/share/$code': { href: '/share/x' },
  '/sign-in/$': { href: '/sign-in/x' },
  '/sign-up/$': { href: '/sign-up/x' },
  '/studies/$': { href: '/studies/x' },
  '/studii/$slug/exploreaza': { href: '/studii/populatia-si-mobilitatea-romaniei/exploreaza' },
  ...Object.fromEntries(([['', ''], ['demografie', 'Analiză demografică'], ['editii', 'Ediții și corecturi'], ['metodologie', 'Metodologie și surse'], ['play', 'Play'], ['sinteza', 'Sinteză vizuală']] as const).map(([page, title]) => [
      `/studii/$slug/${page}`,
      { href: `/studii/populatia-si-mobilitatea-romaniei${page && `/${page}`}`, crumbs: ['Studii', 'România dincolo de granițele administrative', ...(title ? [title] : [])].join(' > ') },
    ])),
  '/unsubscribe/$token': { href: '/unsubscribe/x' },
}


/** The routes that answer a page: not a layout above others, not a file or a feed. */
const PAGES = ROUTES.filter((route) => {
  const children = Object.values((route.children ?? {}) as Record<string, AnyRoute>)
  return route.path !== undefined && !(route.id as string).endsWith('/_lists') && !children.some((child) => child.path === '/') && !(route.options.server && !route.options.head)
}).map((route) => {
  const id = route.id as string
  const fullPath = (route.fullPath as string).replace(/(.)\/$/u, '$1')
  // A pathless layout (`/parlament/_lists`) is no part of an address.
  return { id: id.replace('/_lists', ''), sample: SAMPLES[id.replace('/_lists', '')] ?? (fullPath.includes('$') ? undefined : { href: fullPath }) }
})
const CONFIGURED = 'https://configured.example'
/** Every address a head writes. The 2027 proposal is in search on the site's own host only: elsewhere it names its address alone. */
const addressesOf = (id: string, { canonical, pair, markdown, crumbs }: Awaited<ReturnType<typeof serverAnswer>>) =>
  JSON.stringify(id === '/national-budget/2027/proiect' ? { canonical } : { canonical, pair, markdown, crumbs })
const routeAt = (pathname: string) => routerFor('/').getMatchedRoutes(pathname)[2]?.id.replace('/_lists', '')
/** What the root says of a page without words of its own. */
const SITE_DESCRIPTIONS: readonly string[] = Object.values(SITE_SHARE_WORDS).map(({ description }) => description)
/** An address in each list of the sitemap the API fills. */
const LISTED: Readonly<Record<string, string>> = {
  entities: '4305857',
  'procurement-institutions': '4305857',
  'public-enterprises': '1590082',
  'public-enterprise-authorities': '4305857',
  courts: 'JudecatoriaBUFTEA',
  'ins-datasets': 'POP107D',
  'ins-territories': '54975',
  elections: 'ro:local:2024',
  'election-places': '54975',
  companies: '1590082',
}
/** Each page a breadcrumb named, and the page that named it. */
const above: { readonly of: string; readonly item: string; readonly locale: 'ro' | 'en' }[] = []

describe('every route of the site', () => {
  it('has an address to be read at', () => {
    expect(PAGES.filter(({ sample }) => !sample).map(({ id }) => id)).toEqual([])
    const ids = new Set(PAGES.map(({ id }) => id))
    for (const list of [SAMPLES, NOT_SERVED, NO_PAIR, NO_CRUMBS, NAMES_ITSELF, CANONICAL, REDIRECTS]) expect(Object.keys(list).filter((id) => !ids.has(id))).toEqual([])
    expect(IN_SEARCH.filter((id) => !ids.has(id))).toEqual([])
  })

  it('keeps in search every page the sitemap lists', () => {
    const sections = [...readFileSync('public/sitemap-sections.xml', 'utf8').matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => new URL(loc!).pathname)
    expect(sections.length).toBeGreaterThan(30)
    expect(Object.keys(LISTED)).toEqual([...knownSitemapTypes()])
    const records = Object.entries(LISTED).map(([type, key]) => sitemapPathOf(type, key) ?? type)
    for (const path of [...sections, ...records]) expect(IN_SEARCH, path).toContain(routeAt(path))
  })

  it('lists the published studies at addresses that lead nowhere else, in both languages', async () => {
    const file = await respondChildSitemap(STUDIES_SITEMAP_PATH.replace('/sitemap-', ''), { env: {} })
    const listed = [...(await file.text()).matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => loc!)
    expect(listed.length).toBeGreaterThan(1)
    for (const address of listed) {
      const href = address.replace(SITE, '')
      expect(await serverAnswer(href), address).toMatchObject({ status: 200, robots: ['index,follow'], canonical: [address] })
      expect(await serverAnswer(english(href)), english(address)).toMatchObject({ status: 200 })
    }
  })

  it.each(PAGES.filter(({ sample }) => sample))('$id', async ({ id, sample }) => {
    const { href, data, loader = id, crumbs } = sample!
    // The service knows no such link; one that is only away is a 503 (`-share-code.test.ts`).
    if (id === '/share/$code') vi.stubGlobal('fetch', async () => Response.json({ ok: false }, { status: 404 }))
    for (const locale of ['ro', 'en'] as const) {
      if (data !== undefined) read = { loader, data: typeof data === 'function' ? data(locale) : data }
      const address = locale === 'en' ? english(href) : href
      const page = await serverAnswer(address)
      if (id in NOT_SERVED) {
        expect(page.status, NOT_SERVED[id]).toBe(import.meta.env.DEV && id === '/test-error' ? 200 : 404)
        continue
      }
      if (id in REDIRECTS || page.location !== undefined) {
        const to = new URL(page.location ?? address, SITE)
        expect({ leads: page.location !== undefined, to: routeAt(to.pathname), english: to.searchParams.get('lang') === 'en' }, `${address}: a redirect stands in REDIRECTS`).toEqual({
          leads: true,
          to: REDIRECTS[id],
          english: locale === 'en',
        })
        continue
      }
      expect(page.status, address).toBe(200)
      // One address for every head, wherever the request came in: the configured one.
      site.env.VITE_SITE_URL = CONFIGURED
      expect(addressesOf(id, await serverAnswer(address)), address).toBe(addressesOf(id, page).split(SITE).join(CONFIGURED))
      delete site.env.VITE_SITE_URL
      const kept = IN_SEARCH.includes(id) && !(locale === 'en' && NO_PAIR[id] === ROMANIAN_STUDY)
      expect(page.robots, `${address}: a page in search stands in IN_SEARCH, in both languages`).toEqual([kept ? 'index,follow' : expect.stringMatching(/^noindex/u)])
      // Also a study's English address, which is kept out of search.
      if (IN_SEARCH.includes(id)) {
        expect(page.description, address).toHaveLength(1)
        expect(SITE_DESCRIPTIONS, `${address} has a description of its own`).not.toContain(page.description![0])
      }
      if (!kept) {
        expect({ crumbs: page.crumbs, pair: page.pair, markdown: page.markdown }, `${address} is kept out of search: no breadcrumb, no other address`).toEqual({ crumbs: [], pair: [], markdown: [] })
        expect(page.canonical, address).toHaveLength(id in NAMES_ITSELF ? 1 : 0)
        if (locale === 'ro') expect(crumbs, `${address} is kept out of search`).toBeUndefined()
        continue
      }
      const path = CANONICAL[id] ?? href
      const inRomanian = path === '/' ? SITE : `${SITE}${path}`
      const inEnglish = NO_PAIR[id] === ROMANIAN_ONLY ? inRomanian : `${SITE}${english(path)}`
      expect(page.title, address).toHaveLength(1)
      expect(page.title![0], address).not.toBe('Transparenta.eu')
      expect(page.canonical, address).toEqual([locale === 'en' ? inEnglish : inRomanian])
      if (id in NO_PAIR) expect(page.pair, NO_PAIR[id]).toEqual([])
      else expect(page.pair, address).toEqual([`ro ${inRomanian}`, `en ${inEnglish}`, `x-default ${inRomanian}`])
      // A page with a version for agents names it, in the language of the page.
      const markdown = `${path === '/' ? `${SITE}/index` : inRomanian}.md${locale === 'en' ? '?lang=en' : ''}`
      expect(page.markdown, address).toEqual(id in MARKDOWN_RENDERERS ? [markdown] : [])

      const record = id.replace('/$lang', '').includes('$')
      // A section's words are its own: whole sentences, never cut. A record's may be its source's.
      if (!record) expect(page.description![0], address).toMatch(/[.?]$/u)
      if (!record || id in NO_CRUMBS) {
        expect(page.crumbs, NO_CRUMBS[id] ?? address).toEqual([])
        continue
      }
      expect(page.crumbs, `${address}: one breadcrumb`).toHaveLength(1)
      const [trail] = page.crumbs!
      expect(trail!.map(({ position }) => position)).toEqual(trail!.map((_, index) => index + 1))
      if (locale === 'ro') expect(trail!.map(({ name }) => name).join(' > ')).toBe(crumbs)
      expect(trail![trail!.length - 1]!.item).toBe(page.canonical![0])
      above.push(...trail!.slice(0, -1).map(({ item }) => ({ of: address, item, locale })))
    }
  })

  it('names in a breadcrumb only pages that are in search, in the language of the page', () => {
    for (const { of, item, locale } of above) {
      const url = new URL(item)
      expect(url.origin, of).toBe(SITE)
      expect(IN_SEARCH, `${of} names ${item}`).toContain(routeAt(url.pathname))
      expect(locale === 'en' ? url.searchParams.get('lang') === 'en' || url.pathname.startsWith('/en/') : url.search === '', item).toBe(true)
    }
  })
})
