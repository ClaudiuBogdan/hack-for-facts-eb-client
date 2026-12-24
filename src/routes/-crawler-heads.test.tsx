import { createMemoryHistory, createRouter, HeadContent, RouterContextProvider, type AnyRoute } from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { parseAppSearch, stringifyAppSearch } from '@/lib/router-search-codec'

/**
 * What the server sends a crawler (GSC-001): the site's real route tree, each route's own `beforeLoad`, loader and
 * `head`, and the real catalogues. A page kept in search names itself and its own address, in the language of the
 * address; one kept out says so and names no address.
 */

vi.mock('@tanstack/react-start/server', () => ({ setResponseStatus: vi.fn(), getRequestUrl: () => new URL('https://transparenta.eu/') }))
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
// The stand-in for Lingui answers with the source text. A head is read here in the catalogues' own words: a text not
// extracted, or left without a translation, shows as it would on the site.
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
        _: (source: string) => {
          const id = generateMessageId(source)
          const text = catalogs[active]?.[id]
          return Array.isArray(text) ? text.join('') : id
        },
      }
    },
  }
})

const { createQueryClient } = await import('@/lib/queryClient')
const { routeTree } = await import('@/routeTree.gen')

const routerFor = (href: string) =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [href] }),
    context: { queryClient: createQueryClient() },
    parseSearch: parseAppSearch,
    stringifySearch: stringifyAppSearch,
    isServer: true,
  })
function everyRoute(route: AnyRoute): AnyRoute[] {
  return [route, ...Object.values((route.children ?? {}) as Record<string, AnyRoute>).flatMap(everyRoute)]
}
routerFor('/')
for (const route of everyRoute(routeTree as unknown as AnyRoute)) {
  if (route.id === '__root__') continue
  // The page's own code: only what decides the answer and the head runs here.
  route.lazyFn = undefined
  route.options.component = undefined
}

const realWindow = globalThis.window
beforeAll(() => {
  // A server render has no window.
  Reflect.deleteProperty(globalThis, 'window')
})
afterAll(() => {
  Object.defineProperty(globalThis, 'window', { value: realWindow, configurable: true, writable: true })
})

/** The answer the server sends for `href`: where it leads, or the head of its page. */
async function serverAnswer(href: string) {
  const router = routerFor(href)
  await router.load()
  const { redirect, statusCode } = router.state
  if (redirect) return { status: redirect.status, location: redirect.headers.get('Location') }
  const html = renderToString(
    <RouterContextProvider router={router}>
      <HeadContent />
    </RouterContextProvider>,
  )
  const all = (pattern: RegExp) => [...html.matchAll(pattern)].map((match) => match[1]!.replace(/&#x27;/gu, "'").replace(/&amp;/gu, '&'))
  return {
    status: statusCode,
    title: all(/<title>([^<]*)<\/title>/gu),
    description: all(/<meta name="description" content="([^"]*)"/gu),
    ogTitle: all(/<meta property="og:title" content="([^"]*)"/gu),
    ogLocale: all(/<meta property="og:locale" content="([^"]*)"/gu),
    robots: all(/<meta name="robots" content="([^"]*)"/gu),
    canonical: all(/<link rel="canonical" href="([^"]*)"/gu),
    languages: all(/<link rel="alternate" hrefLang="([^"]*)"/giu),
    html,
  }
}

/**
 * The PNRR records: the head says what kind of page it is, for every record alike. The server answers these pages before it reads
 * anything, so it cannot tell what kind of record a page is about. Every record page is kept out of search until it can.
 */
const NOT_INDEXED = [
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
  it.each(NOT_INDEXED.flatMap((page) => (['ro', 'en'] as const).map((locale) => ({ ...page, locale, href: locale === 'en' ? `${page.path}?lang=en` : page.path }))))(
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
      expect(answer.html).not.toContain(page.key)
    },
  )
})

/** The section and its views are not records. */
describe('the PNRR section stays in search', () => {
  it.each(['/pnrr', '/pnrr/proiecte', '/pnrr/organizatii', '/pnrr/judete', '/pnrr/surse', '/pnrr/verificare'])('%s', async (path) => {
    const { robots, title } = await serverAnswer(path)
    expect(title).toHaveLength(1)
    expect(String(robots)).not.toContain('noindex')
  })
})
