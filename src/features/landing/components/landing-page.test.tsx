import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import { LANDING_GROUPS, visibleGroups } from '@/features/landing/lib/landing-groups'
import { NATIONAL_FACTS, formatFact } from '@/features/landing/lib/national-facts'
import { MARGIN_FIELD_MIN_WIDTH_PX } from '@/features/landing/lib/margin-field'
import { ANGELS, CONTRIBUTORS, FOUNDER } from '@/features/landing/lib/people'
import { getUserLocale } from '@/lib/utils'
import { LandingPage } from './landing-page'

/** Figures are written in the active locale's separators; the test env mocks it. */
const locale = getUserLocale() === 'en' ? 'en' : 'ro'

/**
 * The page's contract, as far as a unit test can hold it.
 *
 * Two things matter here and both are about the server. First, every word on
 * the page has to be in the HTML the server sends — the reveal, the scramble
 * and the count-up all decorate text that is already there, and a reader whose
 * JavaScript never arrives gets the whole page. Second, nothing that was ever a
 * prototype marker may survive, because `yarn build:validate` greps the build
 * for it.
 */

/** The href the router would build: path params filled in, an object search as the query. */
function mockHref(to: unknown, params?: Record<string, string>, search?: unknown): string {
  if (typeof to !== 'string') return '#'
  const path = Object.entries(params ?? {}).reduce((built, [key, value]) => built.replace(`$${key}`, encodeURIComponent(value)), to)
  if (typeof search === 'function') search = search(address.search)
  const query = search && typeof search === 'object' ? new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)])).toString() : ''
  return query ? `${path}?${query}` : path
}

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    preload: _preload,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params?: Record<string, string>
    readonly search?: unknown
    readonly preload?: unknown
  }) => (
    <a href={mockHref(to, params, search)} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useMatches: ({ select }: { select: (matches: readonly unknown[]) => boolean }) =>
    select([{ context: { locale: address.locale }, search: address.search }]),
  useSearch: (options?: { readonly select?: (search: Record<string, unknown>) => unknown }) => (options?.select ? options.select(address.search) : address.search),
}))

/** The address the page reads, changed by a test as a navigation would. */
const address = vi.hoisted(() => ({ locale: 'ro', search: {} as Record<string, unknown> }))

vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({
  searchEntitiesLive: vi.fn(),
}))

describe('LandingPage', () => {
  it('keeps English on translated links and only the destination’s own filters in server HTML', () => {
    address.locale = 'en'
    address.search = { lang: 'en', q: 'Cluj', harta: 'venituri' }
    try {
      const node = document.createElement('div')
      node.innerHTML = renderToStaticMarkup(<QueryClientProvider client={createTestQueryClient()}><LandingPage /></QueryClientProvider>)
      const links = Array.from(node.querySelectorAll('a'), (link) => link.getAttribute('href'))
      expect(links).toContain('/entities/4305857?lang=en')
      expect(links).toContain('/public-institutions?lang=en')
      expect(links).toContain('https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-21102026-ap')
      expect(links).toContain('/studii?lang=en')
      expect(links).toContain('/national-budget/analytics?perioada=2025&lang=en')
      expect(links).toContain('/national-budget/analytics?tip=sold&perioada=2025&lang=en')
      for (const path of ['/companies', '/procurement', '/legislation']) {
        expect(links.filter((href) => href === path + '?lang=en')).toHaveLength(2)
        expect(links).not.toContain(path)
      }
      expect(links).not.toContainEqual(expect.stringMatching(/^(https?:|mailto:).*lang=en/u))
    } finally {
      address.locale = 'ro'
      address.search = {}
    }
  })

  it('follows the resolved root locale even if the router parsed a quoted value into en', () => {
    address.search = { lang: 'en' }
    try {
      const html = renderToStaticMarkup(<QueryClientProvider client={createTestQueryClient()}><LandingPage /></QueryClientProvider>)
      expect(html).toContain('href="/companies"')
      expect(html).not.toContain('href="/companies?lang=en"')
    } finally {
      address.search = {}
    }
  })

  it('server-renders every word and nothing that must not ship', () => {
    const html = renderToStaticMarkup(
      <QueryClientProvider client={createTestQueryClient()}>
        <LandingPage />
      </QueryClientProvider>,
    )

    expect(html).toContain('pe înțeles')
    for (const group of LANDING_GROUPS) {
      for (const entry of group.entries.filter((candidate) => candidate.gate === undefined)) {
        expect(html).toContain(`href="${entry.to}"`)
      }
    }
    for (const fact of NATIONAL_FACTS) {
      expect(html).toContain(formatFact(fact, locale))
    }
    // Each figure leads to a page that shows it, and the published studies are linked.
    for (const href of ['https://ec.europa.eu/eurostat/web/products-euro-indicators/w/2-21102026-ap', '/national-budget/analytics?perioada=2025', '/national-budget/analytics?tip=sold&amp;perioada=2025', '/ins/seturi/POP105A', '/studii']) {
      expect(html).toContain(`href="${href}"`)
    }
    expect(html).toContain('Eurostat · România, GDP mp, 2025 · prețuri curente, provizoriu')
    // Every tile opens in the same tab.
    expect(html).not.toMatch(/<a href="https:\/\/ec\.europa\.eu\/[^>]*target=/u)
    expect(html).toContain(FOUNDER.name)
    for (const angel of ANGELS) expect(html).toContain(angel.name)
    // The people close the page, after the map, and keep their contributors row.
    expect(html.indexOf('id="budget-map-title"')).toBeLessThan(html.indexOf(FOUNDER.name))
    for (const contributor of CONTRIBUTORS) expect(html).toContain(contributor.name)

    expect(html).not.toContain('MUST_NOT_SHIP')
    expect(html).not.toContain('data-dev-marker')
    // No hidden state in the server HTML: the reveal arms client-side only.
    expect(html).not.toContain('data-reveal="pending"')
  })

  it('renders the search, the shortcuts and the index as reachable controls', () => {
    render(<LandingPage />, { queryClient: createTestQueryClient() })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/pe înțeles/)
    // Two comboboxes: the search field, and the budget map's picker.
    expect(screen.getAllByRole('combobox').filter((element) => element.tagName === 'INPUT')).toHaveLength(1)
    expect(screen.getByRole('combobox', { name: /Harta afișată/ })).toBeInTheDocument()

    const shortcuts = screen.getByRole('navigation', { name: 'Scurtături' })
    expect(within(shortcuts).getAllByRole('link')).toHaveLength(3)

    // Every group is a labelled section whose heading carries its real title.
    // Under test the `msg` macro is mocked to the source string itself.
    for (const group of visibleGroups()) {
      const title = group.title as unknown as string
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument()
    }
    // The areas switched off in this build (`src/config/feature-flags.ts`) are not linked; the ones on are.
    expect(document.querySelector('a[href="/investitii-publice"]')).toBeNull()
    expect(document.querySelector('a[href="/alegeri"]')).not.toBeNull()
  })

  it('opens with the field filled from a search link, and a new term starts it afresh while the map keeps the draft', async () => {
    const user = userEvent.setup()
    try {
      address.search = { q: 'primaria cluj' }
      const page = render(<LandingPage />, { queryClient: createTestQueryClient() })
      const field = () => screen.getAllByRole<HTMLInputElement>('combobox')[0]
      expect(field()).toHaveValue('primaria cluj')
      // The reader edits; the budget map writes its own key: the draft stays.
      await user.clear(field())
      await user.type(field(), 'ciorna')
      address.search = { q: 'primaria cluj', harta: 'venituri' }
      page.rerender(<LandingPage />)
      expect(field()).toHaveValue('ciorna')
      // Another term (a link, Back): the field starts with it.
      address.search = { q: 2816464, harta: 'venituri' }
      page.rerender(<LandingPage />)
      expect(field()).toHaveValue('2816464')
      // No term: an empty field.
      address.search = { harta: 'venituri' }
      page.rerender(<LandingPage />)
      expect(field()).toHaveValue('')
    } finally {
      address.search = {}
    }
  })

  it('shows the margin field only from the breakpoint the field module names', () => {
    render(<LandingPage />, { queryClient: createTestQueryClient() })

    // The class is what hides the field; the module is what script asks. They must agree.
    const wrapper = document.querySelector('canvas[data-field-canvas]')?.closest('.hidden')
    expect(wrapper?.classList).toContain(`min-[${MARGIN_FIELD_MIN_WIDTH_PX}px]:block`)
  })

  it('ends the early script’s watch for figures once its own code runs', () => {
    const watching = vi.fn()
    window.__earlyCount = watching
    render(<LandingPage />)
    expect(watching).toHaveBeenCalledTimes(1)
    delete window.__earlyCount
  })
})
