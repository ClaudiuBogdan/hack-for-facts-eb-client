import { createMemoryHistory, createRoute, createRouter } from '@tanstack/react-router'
import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'

// Use the real emitter. The shared test stand-in neither merges messages nor fires change.
vi.mock('@lingui/core', async () => {
  const file = process.cwd() + '/node_modules/@lingui/core/dist/index.mjs'
  const core: typeof import('@lingui/core') = await import(/* @vite-ignore */ file)
  return { ...core, i18n: core.setupI18n() }
})
vi.mock('@/config/env', () => ({
  env: { VITE_APP_ENVIRONMENT: 'test', VITE_API_URL: 'http://localhost:3711', NODE_ENV: 'test' },
  getSiteUrl: () => 'http://localhost:3711',
  getRuntimeConfigBootstrapScript: () => '',
  isNgoRegistryEnabled: () => false,
}))
vi.mock('@/lib/user-preferences', async (original) => ({
  ...(await original<typeof import('@/lib/user-preferences')>()),
  readRequestCookie: async () => null,
  readUserCurrencyPreference: async () => 'RON',
  readUserInflationAdjustedPreference: async () => false,
}))
vi.mock('@/components/data-trust/page-notice-cookie', () => ({ readDismissedNotices: async () => [] }))

it('the mounted root adds the full language on intent, without rendering again, and keeps it on subsequent acts', async () => {
  const { i18n } = await import('@lingui/core')
  const { registerServerCatalogs, translatorFor } = await import('@/lib/i18n')
  const { Route: root } = await import('./__root')
  const main = vi.fn(async () => ({ messages: { shell: 'Acasă', title: 'Lege', other: 'Companie' } }))
  const english = vi.fn(async () => ({ messages: { title: 'Act' } }))
  const section = vi.fn(async () => ({ messages: { title: 'Lege' } }))
  registerServerCatalogs({
    messages: { '../locales/ro/messages.po': main, '../locales/en/messages.po': english },
    admin: {},
    pnrr: {},
    parts: {
      '../locales/ro/parts/catalog-core.js': { messages: { shell: 'Acasă' } },
      '../locales/ro/parts/catalog-legislation.js': section,
    },
  })
  const act = createRoute({ getParentRoute: () => root, path: 'legislation/acts/$actId' })
  const other = createRoute({ getParentRoute: () => root, path: 'cookie-policy' })
  const router = createRouter({
    routeTree: root.addChildren([act, other]),
    history: createMemoryHistory({ initialEntries: ['/legislation/acts/1'] }),
    context: { queryClient: new QueryClient() },
    isServer: false,
  })
  await router.load()
  expect(i18n._('title')).toBe('Lege')
  expect(main).not.toHaveBeenCalled()
  const changed = vi.fn()
  i18n.on('change', changed)
  await router.preloadRoute({ to: '/cookie-policy' })
  const next = { to: '/legislation/acts/$actId', params: { actId: '2' } } as const
  await router.preloadRoute(next)
  expect(i18n._('other')).toBe('Companie')
  expect(i18n._('title')).toBe('Lege')
  await router.navigate(next)
  expect(changed).not.toHaveBeenCalled()
  expect(main).toHaveBeenCalledTimes(1)
  expect(section).toHaveBeenCalledTimes(1)
  expect(translatorFor('ro', '/legislation/acts/2')._('title')).toBe('Lege')
  // A redirect met on intent can lead to the other language: its texts are fetched, the page being read keeps its own.
  await router.preloadRoute({ to: '/cookie-policy', search: { lang: 'en' } } as never)
  expect(english).toHaveBeenCalledTimes(1)
  expect(i18n.locale).toBe('ro')
  expect(i18n._('title')).toBe('Lege')
})
