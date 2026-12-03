import { isRedirect } from '@tanstack/react-router'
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
  readonly location: { readonly pathname: string; readonly searchStr: string; readonly href: string }
  readonly cause: 'enter' | 'stay'
  readonly preload: boolean
}) => Promise<{ readonly locale: string }>
const beforeLoad = rootRoute.options.beforeLoad as unknown as BeforeLoad
/** A load of `href`: the first (`enter`), or a client navigation after it (`stay`, the root match stays). */
const at = (href: string, cause: 'enter' | 'stay' = 'enter', preload = false) => {
  const url = new URL(href, 'http://localhost:3000')
  return { location: { pathname: url.pathname, searchStr: url.search, href: url.pathname + url.search }, cause, preload }
}

afterEach(() => {
  cookies.values = {}
  vi.unstubAllEnvs()
})

describe('the root route\'s language: the address alone (owner, 3 Dec 2026)', () => {
  it('renders a bare address in Romanian on the server, whatever the language cookie says', async () => {
    vi.stubEnv('SSR', true)
    cookies.values['user-locale'] = 'en'
    expect((await beforeLoad(at('/ins'))).locale).toBe('ro')
    expect((await beforeLoad(at('/ins?lang=en'))).locale).toBe('en')
  })

  it('loads a client navigation that changes the language as a full document, so nothing is left half-translated', async () => {
    // The test build's Lingui is English: a bare address is a Romanian page.
    const failure = await beforeLoad(at('/ins?view=table', 'stay')).then(() => null, (error: unknown) => error)
    expect(isRedirect(failure)).toBe(true)
    expect((failure as { options: { href?: string; reloadDocument?: boolean } }).options).toMatchObject({ href: '/ins?view=table', reloadDocument: true })
  })

  it('stays in place for a navigation in the page\'s own language', async () => {
    expect((await beforeLoad(at('/ins?lang=en', 'stay'))).locale).toBe('en')
  })

  it('activates the address\'s language on a first load, and leaves a preload alone', async () => {
    expect((await beforeLoad(at('/ins'))).locale).toBe('ro')
    expect((await beforeLoad(at('/ins?lang=en', 'stay', true))).locale).toBe('en')
  })
})
