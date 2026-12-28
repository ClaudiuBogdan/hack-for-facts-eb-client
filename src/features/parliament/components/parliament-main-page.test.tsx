import type { ReactNode } from 'react'
import { QueryClient } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@/test/test-utils'

/**
 * The main page, variant b of `main-head` (owner, 10 Dec 2026): the head with the six lists, the figures of the
 * loader's window, the hubs' in-page bar (no Parliament section bar), then the page's bands in order.
 */

const state = vi.hoisted(() => ({
  search: { lang: 'en' } as Record<string, unknown>,
  loader: { complete: true, windowStart: '2025-12-10' } as Record<string, unknown>,
}))

vi.mock('../hooks/use-parliament-locale', () => ({ useParliamentLocale: () => 'ro' }))

vi.mock('@tanstack/react-router', () => ({
  getRouteApi: () => ({ useLoaderData: () => state.loader }),
  Link: ({
    to,
    params,
    search,
    children,
    className,
  }: {
    to: string
    params?: Record<string, string>
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
    className?: string
  }) => {
    const path = Object.entries(params ?? {}).reduce((acc, [key, value]) => acc.replace(`$${key}`, value), to)
    const next = typeof search === 'function' ? search(state.search) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return (
      <a href={query ? `${path}?${query}` : path} className={className}>
        {children}
      </a>
    )
  },
}))

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentHub: () => ({ data: { groups: [], memberCountByChamber: { camera: 330, senat: 134 } } }),
  useParliamentFreshness: () => ({ data: {} }),
  useParliamentVotes: () => ({ data: { votes: [] } }),
  useParliamentBills: () => ({ data: { bills: [] } }),
  useParliamentAgendas: () => ({ data: { agendas: [] } }),
}))

// The figures' reads are real queries: nothing may reach the network.
const api = vi.hoisted(() => ({
  fetchParliamentVotes: vi.fn(),
  fetchParliamentBillStatusCounts: vi.fn(),
  fetchParliamentPromulgatedLaws: vi.fn(),
}))
vi.mock('../api/parliament-api', async () => ({
  ...(await vi.importActual<typeof import('../api/parliament-api')>('../api/parliament-api')),
  fetchParliamentVotes: api.fetchParliamentVotes,
}))
vi.mock('../api/parliament-bills-list-api', async () => ({
  ...(await vi.importActual<typeof import('../api/parliament-bills-list-api')>('../api/parliament-bills-list-api')),
  fetchParliamentBillStatusCounts: api.fetchParliamentBillStatusCounts,
}))
vi.mock('../api/parliament-promulgated-laws-api', () => ({ fetchParliamentPromulgatedLaws: api.fetchParliamentPromulgatedLaws }))

import { hubBillStatusCountsQuery, hubPromulgatedLawsQuery, hubVotesCountSearch, parliamentVotesQuery } from '../hooks/parliament-hub-queries'
import { ParliamentMainPage } from './parliament-main-page'

const COUNTS = { total: 1252, in_progress: 954, promulgated: 236, rejected: 40, withdrawn: 10, lapsed: 12, unknown: 0 }

/** A client holding the figures' answers under the keys of `windowStart`, as the server's seed leaves them. No laws: the days are not loaded. */
function seeded(windowStart: string, votes: Record<string, unknown> | null, counts: typeof COUNTS | null = COUNTS, laws: { laws: number; withoutDate: number } | null = null): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  if (votes) client.setQueryData(parliamentVotesQuery(hubVotesCountSearch(windowStart)).queryKey, { votes: [], pageSize: 1, hasNextPage: true, ...votes })
  client.setQueryData(hubBillStatusCountsQuery(windowStart).queryKey, counts)
  client.setQueryData(hubPromulgatedLawsQuery(windowStart).queryKey, laws)
  return client
}

const figures = () => screen.getByRole('region', { name: 'Cifre-cheie' })

beforeEach(() => {
  state.search = { lang: 'en' }
  state.loader = { complete: true, windowStart: '2025-12-10' }
  api.fetchParliamentVotes.mockReset().mockReturnValue(new Promise(() => undefined))
  api.fetchParliamentBillStatusCounts.mockReset().mockReturnValue(new Promise(() => undefined))
  api.fetchParliamentPromulgatedLaws.mockReset().mockResolvedValue(null)
})

describe('ParliamentMainPage', () => {
  it('has no Parliament section bar: its in-page bar names the page’s own bands, each an anchor to its band', () => {
    const { container } = render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613, totalEstimated: false }) })
    expect(container.querySelector('[data-parliament-bar]')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Secțiunile Parlamentului' })).not.toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(nav).toHaveTextContent(/^Parlament/u)
    const anchors = within(nav).getAllByRole('link')
    expect(anchors.map((link) => link.textContent)).toEqual(['Ordinea de zi', 'Voturi', 'Proiecte de lege', 'Parlamentari'])
    expect(anchors.map((link) => link.getAttribute('href'))).toEqual(['#agenda', '#voturi', '#proiecte', '#grupuri'])
    for (const link of anchors) expect(container.querySelector(link.getAttribute('href') ?? '')).toBeInstanceOf(HTMLElement)
  })

  it('draws the head, the figures, the bar, then the bands in the page’s order and the six lists last', () => {
    const { container } = render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613, totalEstimated: false }) })
    const order = [...container.querySelectorAll('h1, [data-parliament-figures], nav[aria-label="Secțiunile paginii"], section[id], [data-parliament-all-pages]')].map(
      (element) => element.id || (element.tagName === 'H1' ? 'h1' : element.tagName === 'NAV' ? 'nav' : element.hasAttribute('data-parliament-figures') ? 'figures' : 'all-pages'),
    )
    expect(order).toEqual(['h1', 'figures', 'nav', 'agenda', 'voturi', 'proiecte', 'grupuri', 'all-pages'])
  })

  it('keeps the latest votes in the head only: no separate phone block under the bar', () => {
    render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613, totalEstimated: false }) })
    expect(document.getElementById('parlament-head-votes-title')).toBeInstanceOf(HTMLElement)
    expect(document.getElementById('parlament-band-votes-title')).toBeNull()
  })

  it('prints the figures of the loader’s window, each linked to its list with the window, keeping the language', () => {
    render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613, totalEstimated: false }) })
    const band = figures()
    const values = within(band).getAllByRole('definition').map((cell) => cell.querySelector('.sr-only')?.textContent)
    expect(values).toEqual(['1.613', '954'])

    const votes = within(band).getByRole('link', { name: 'Voturi în plen în ultimele 12 luni' })
    expect(votes).toHaveAttribute('href', '/parlament/voturi?from=2025-12-10&lang=en')
    expect(band).toHaveTextContent('de la 10 decembrie 2025')

    const bills = within(band).getByRole('link', { name: 'Proiecte în dezbatere cu activitate în ultimele 12 luni' })
    expect(bills).toHaveAttribute('href', '/parlament/proiecte?from=2025-12-10&billLocation=camera&lang=en')
    expect(band).toHaveTextContent('din 1.252 de proiecte cu o etapă nouă')
    // Where the promulgation days are not loaded there is no laws figure, and never a 0.
    expect(band).not.toHaveTextContent(/promulgat/u)
    expect(api.fetchParliamentVotes).not.toHaveBeenCalled()
    expect(api.fetchParliamentBillStatusCounts).not.toHaveBeenCalled()
  })

  it('adds the laws promulgated in the window, with those whose day is missing under it', () => {
    const votes = { total: 1613, totalEstimated: false }
    const { unmount } = render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', votes, COUNTS, { laws: 237, withoutDate: 6 }) })
    expect(within(figures()).getAllByRole('definition').map((cell) => cell.querySelector('.sr-only')?.textContent)).toEqual(['1.613', '954', '237'])
    expect(figures()).toHaveTextContent('alte 6 legi nu au ziua promulgării')
    // No list shows these laws: the bills list counts bills, by their last step.
    expect(within(figures()).getAllByRole('link')).toHaveLength(2)
    unmount()

    render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', votes, COUNTS, { laws: 243, withoutDate: 0 }) })
    expect(figures()).toHaveTextContent('Legi promulgate în ultimele 12 luni')
    expect(figures()).not.toHaveTextContent(/ziua promulgării/u)
  })

  it('prints the other two figures while the laws are still being read', () => {
    api.fetchParliamentPromulgatedLaws.mockReturnValue(new Promise(() => undefined))
    const client = seeded('2025-12-10', { total: 1613, totalEstimated: false })
    client.removeQueries({ queryKey: hubPromulgatedLawsQuery('2025-12-10').queryKey })
    render(<ParliamentMainPage />, { queryClient: client })
    expect(within(figures()).getAllByRole('definition')).toHaveLength(2)
    expect(api.fetchParliamentPromulgatedLaws).toHaveBeenCalledTimes(1)
  })

  it('takes the window from the loader’s data: the reads are asked under its day', () => {
    state.loader = { complete: true, windowStart: '2024-02-29' }
    render(<ParliamentMainPage />, { queryClient: seeded('2024-02-29', { total: 1700, totalEstimated: false }) })
    expect(figures()).toHaveTextContent('de la 29 februarie 2024')
    expect(within(figures()).getByRole('link', { name: 'Voturi în plen în ultimele 12 luni' })).toHaveAttribute('href', '/parlament/voturi?from=2024-02-29&lang=en')
    expect(api.fetchParliamentVotes).not.toHaveBeenCalled()
  })

  it('leaves the votes figure out when the server only estimates the count', () => {
    render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 10000, totalEstimated: true }) })
    expect(within(figures()).queryByRole('link', { name: 'Voturi în plen în ultimele 12 luni' })).not.toBeInTheDocument()
    expect(within(figures()).getAllByRole('definition')).toHaveLength(1)
  })

  it('leaves it out too when the server does not say whether the count is exact', () => {
    render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613 }) })
    expect(within(figures()).queryByRole('link', { name: 'Voturi în plen în ultimele 12 luni' })).not.toBeInTheDocument()
  })

  it('draws no figures row when neither read gives an exact figure, and no error either', () => {
    const { container } = render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 10000, totalEstimated: true }, null) })
    expect(container.querySelector('[data-parliament-figures]')).toBeNull()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says the figures are loading, never 0, while the reads are pending', () => {
    render(<ParliamentMainPage />, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) })
    expect(within(figures()).getByRole('status')).toHaveTextContent('Se încarcă cifrele Parlamentului…')
    expect(within(figures()).queryAllByRole('definition')).toHaveLength(0)
    expect(api.fetchParliamentVotes).toHaveBeenCalledWith({ from: '2025-12-10', pageSize: 1 })
    expect(api.fetchParliamentBillStatusCounts).toHaveBeenCalledWith({ from: '2025-12-10' })
  })

  it('says the figures failed, with a retry, when both reads fail', async () => {
    api.fetchParliamentVotes.mockRejectedValue(new Error('down'))
    api.fetchParliamentBillStatusCounts.mockRejectedValue(new Error('down'))
    render(<ParliamentMainPage />, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) })
    await waitFor(() => expect(within(figures()).getByRole('alert')).toBeInTheDocument())
    within(figures()).getByRole('button', { name: 'Încearcă din nou' }).click()
    await waitFor(() => expect(api.fetchParliamentVotes).toHaveBeenCalledTimes(2))
  })

  it('keeps the figure that answered when the other reads fail', async () => {
    api.fetchParliamentVotes.mockRejectedValue(new Error('down'))
    api.fetchParliamentPromulgatedLaws.mockRejectedValue(new Error('down'))
    api.fetchParliamentBillStatusCounts.mockResolvedValue(COUNTS)
    render(<ParliamentMainPage />, { queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }) })
    await waitFor(() => expect(within(figures()).getAllByRole('definition')).toHaveLength(1))
    expect(within(figures()).getByRole('link', { name: 'Proiecte în dezbatere cu activitate în ultimele 12 luni' })).toBeInTheDocument()
  })
})

/** The way back to the top (owner, 10 Dec 2026): read from the window's scroll on mount, so the position is set first. */
function renderScrolled(draw: () => void) {
  Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: 2000 })
  try {
    draw()
  } finally {
    Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value: 0 })
  }
}

describe('the way back to the top', () => {
  it('is mounted on the main page, and its h1 can take the focus', () => {
    renderScrolled(() => {
      render(<ParliamentMainPage />, { queryClient: seeded('2025-12-10', { total: 1613, totalEstimated: false }) })
    })
    expect(screen.getByRole('button', { name: 'Înapoi sus' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('tabindex', '-1')
  })
})
