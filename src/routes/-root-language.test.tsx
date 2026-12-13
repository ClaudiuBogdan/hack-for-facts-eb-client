import { deflateRawSync } from 'node:zlib'
import { parseAppSearch } from '@/lib/router-search-codec'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The root's `beforeLoad` reads the visitor's preferences: a stale English language cookie stands in for any.
const cookies = vi.hoisted(() => ({ values: {} as Record<string, string> }))
vi.mock('@/lib/user-preferences', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-preferences')>()),
  readRequestCookie: async (name: string) => cookies.values[name] ?? null,
  readUserCurrencyPreference: async () => 'RON',
  readUserInflationAdjustedPreference: async () => false,
}))
vi.mock('@/components/data-trust/page-notice-cookie', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/data-trust/page-notice-cookie')>()),
  readDismissedNotices: async () => [],
}))
vi.mock('@/config/env', () => ({
  env: { VITE_APP_ENVIRONMENT: 'test', VITE_API_URL: 'http://localhost:3000', NODE_ENV: 'test' },
  getSiteUrl: () => 'http://localhost:3000',
  getRuntimeConfigBootstrapScript: () => '',
  isNgoRegistryEnabled: () => false,
}))

const { Route: rootRoute } = await import('./__root')

type BeforeLoad = (input: {
  readonly location: { readonly pathname: string; readonly searchStr: string; readonly search: Record<string, unknown>; readonly href: string }
  readonly cause: 'enter' | 'stay'
  readonly preload: boolean
}) => Promise<{ readonly locale: string }>
const beforeLoad = rootRoute.options.beforeLoad as unknown as BeforeLoad
/** A load of `href`: the first (`enter`), or a client navigation after it (`stay`, the root match stays). */
const at = (href: string, cause: 'enter' | 'stay' = 'enter', preload = false) => {
  const url = new URL(href, 'http://localhost:3000')
  return { location: { pathname: url.pathname, searchStr: url.search, search: parseAppSearch(url.search), href: url.pathname + url.search + url.hash }, cause, preload }
}

const realLocation = window.location
/** The browser's address bar, with its document loads recorded. */
function browserAt(href: string) {
  const loads = { reload: vi.fn(), assign: vi.fn() }
  const url = new URL(href, 'http://localhost:3000')
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { href: url.href, origin: url.origin, pathname: url.pathname, search: url.search, hash: url.hash, ...loads },
  })
  return loads
}

afterEach(() => {
  cookies.values = {}
  vi.unstubAllEnvs()
  Object.defineProperty(window, 'location', { configurable: true, value: realLocation })
})

describe('the root route\'s language: the address alone (owner, 3 Dec 2026)', () => {
  it('renders a bare address in Romanian on the server, whatever the language cookie says', async () => {
    vi.stubEnv('SSR', true)
    cookies.values['user-locale'] = 'en'
    expect((await beforeLoad(at('/ins'))).locale).toBe('ro')
    expect((await beforeLoad(at('/ins?lang=en'))).locale).toBe('en')
  })

  it('loads a client navigation that changes the language as a full document, so nothing is left half-translated', async () => {
    // The test build's Lingui is English: a bare address is a Romanian page. The router has not moved the address yet.
    const loads = browserAt('/ins?lang=en')
    void beforeLoad(at('/ins?view=table', 'stay'))
    await vi.waitFor(() => expect(loads.assign).toHaveBeenCalledWith('/ins?view=table'))
    expect(loads.reload).not.toHaveBeenCalled()
  })

  it('reloads the address the router already moved to, a fragment included: a fragment-only replace would keep the old page (language review, #1)', async () => {
    const loads = browserAt('/legislation/analytics#acte')
    void beforeLoad(at('/legislation/analytics#acte', 'stay'))
    await vi.waitFor(() => expect(loads.reload).toHaveBeenCalled())
    expect(loads.assign).not.toHaveBeenCalled()
  })

  it('stays in place for a navigation in the page\'s own language', async () => {
    expect((await beforeLoad(at('/ins?lang=en', 'stay'))).locale).toBe('en')
  })

  it('activates the address\'s language on a first load, and never loads a document for a preload', async () => {
    expect((await beforeLoad(at('/ins'))).locale).toBe('ro')
    // A preload of a Romanian page from an English one (the hover warm-up skips these; the root must not navigate).
    const loads = browserAt('/ins?lang=en')
    expect((await beforeLoad(at('/ins', 'stay', true))).locale).toBe('ro')
    expect(loads.assign).not.toHaveBeenCalled()
    expect(loads.reload).not.toHaveBeenCalled()
  })
})

it('reparses a chart history entry read before the codec arrived, just once', async () => {
  const chart = { id: 'demo', title: 'Cheltuieli' }
  const token = 'v1.' + deflateRawSync(JSON.stringify(chart)).toString('base64url')
  const href = `/charts/demo?z=${token}&lang=en#series`
  const first = at(href, 'stay')
  expect(first.location.search).toEqual({ z: token, lang: 'en' })
  await expect(beforeLoad(first)).rejects.toMatchObject({ options: { href, replace: true } })
  const retry = at(href, 'stay')
  expect(retry.location.search).toEqual({ chart, lang: 'en' })
  await expect(beforeLoad(retry)).resolves.toMatchObject({ locale: 'en' })
})

it('does not redirect a genuinely damaged chart link', async () => {
  await expect(beforeLoad(at('/charts/demo?z=v1.broken&lang=en', 'stay'))).resolves.toMatchObject({ locale: 'en' })
})
