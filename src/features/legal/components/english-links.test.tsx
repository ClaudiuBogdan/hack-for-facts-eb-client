import { readFileSync, readdirSync } from 'node:fs'
import type { ReactNode } from 'react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, waitFor } from '@/test/test-utils'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { LegislationChangesPage } from './changes/legislation-changes-page'
import { LegalActPage } from './legal-act-page'
import { LegislationActFinder } from './legislation-act-finder'
import { LegislationAnalyticsPage } from './legislation-analytics-page'
import { LegislationPage } from './legislation-page'
import { LegislationShell } from './legislation-shell'

const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => SIGNED_IN,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))
// The site's search has links of its own, given by its own module.
vi.mock('@/features/landing/components/search/deferred-landing-search', () => ({ DeferredLandingSearch: () => <input aria-label="Caută" /> }))

/** The legislation pages, one of each kind, over the fixtures; `links` is the least a loaded page has. */
const PAGES = [
  { name: 'the hub', path: '/legislation', links: 25, page: () => <LegislationPage /> },
  { name: 'the search', path: '/legislation/search?q=Legea+53%2F2003', links: 5, page: () => <LegislationShell activeTab="cauta"><LegislationActFinder search={{ q: 'Legea 53/2003' }} /></LegislationShell> },
  { name: 'the changes', path: '/legislation/changes', links: 6, page: () => <LegislationShell activeTab="modificari"><LegislationChangesPage search={{}} /></LegislationShell> },
  { name: 'the analysis', path: '/legislation/analytics', links: 1, page: () => <LegislationAnalyticsPage /> },
  { name: 'the analysis, acts', path: '/legislation/analytics?vedere=acte', links: 10, page: () => <LegislationAnalyticsPage /> },
  { name: 'the analysis, links between acts', path: '/legislation/analytics?vedere=legaturi', links: 10, page: () => <LegislationAnalyticsPage /> },
  { name: 'an act', path: `/legislation/acts/${legalActDetailFixture.actId}`, links: 2, page: () => <LegalActPage actId={legalActDetailFixture.actId} initialAct={legalActDetailFixture} /> },
] as const

/** The site's own addresses a page leads to, read in a router of its own once the page has its data. */
async function linksOf({ path, links, page }: (typeof PAGES)[number], lang: string) {
  const root = createRootRoute({ validateSearch: (search: Record<string, unknown>) => search })
  const paths = ['/legislation', '/legislation/search', '/legislation/changes', '/legislation/analytics', '/legislation/acts/$actId']
  const router = createRouter({
    routeTree: root.addChildren(paths.map((one) => createRoute({ getParentRoute: () => root, path: one, component: page }))),
    history: createMemoryHistory({ initialEntries: [`${path}${lang ? `${path.includes('?') ? '&' : '?'}lang=${lang}` : ''}`] }),
  })
  await router.load()
  const queryClient = createTestQueryClient()
  const { container } = render(<RouterProvider router={router as never} />, { queryClient })
  const read = () => [...container.querySelectorAll('a[href^="/"]')].map((link) => link.getAttribute('href') ?? '')
  await waitFor(() => {
    expect(queryClient.isFetching()).toBe(0)
    expect(read().length).toBeGreaterThanOrEqual(links)
  }, { timeout: 10_000 })
  return read()
}
const langOf = (href: string) => new URL(href, 'https://example.test').searchParams.get('lang')

/**
 * The address alone decides the language (owner, 3 December 2026): a link without `lang=en` on an English page leads to
 * a Romanian one.
 */
describe('the links of the legislation pages keep the language', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })
  it.each(PAGES)('$name, in English', async (page) => {
    expect([...new Set((await linksOf(page, 'en')).filter((href) => langOf(href) !== 'en'))]).toEqual([])
  })
  // The rows that a page opens later (an act's references, the versions of its text) have their links too.
  it('every link in the components says what it takes along', () => {
    const folder = 'src/features/legal/components'
    const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    const plain = files.flatMap((file) => {
      const source = readFileSync(`${folder}/${file}`, 'utf8')
      const links = source.split(/<Link\b/u).slice(1).map((rest) => /^(?:[^>]|=>)*/u.exec(rest)?.[0] ?? '')
      const anchors = source.match(/<a\b(?:[^>]|=>)*?href=(?:"\/|\{`\/)/gu) ?? []
      return [...links.filter((link) => !/\{\.\.\.|search=\{(?:keepLanguage|inReadersLanguage|keepActView|inActView|leaveDay)\b/u.test(link)), ...anchors].map((link) => `${file}: ${link.trim().slice(0, 80)}`)
    })
    expect(files.length).toBeGreaterThan(50)
    expect(plain).toEqual([])
  })
  it.each(PAGES)('$name, in Romanian, as the address says no language', async (page) => {
    expect((await linksOf(page, '')).filter((href) => langOf(href) !== null)).toEqual([])
  })
})
