import type { ReactNode } from 'react'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { LegalAnalyticsArgs, LegalAnalyticsView } from '@/schemas/legal-analytics'

// a Romanian page: its numbers as Romanian writes them (the test Lingui's own locale is "en")
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

let search: Record<string, unknown> = {}

const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }
const ANONYMOUS: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
let authValue: AuthContextValue = SIGNED_IN

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => authValue,
  // The module's own button reads the provider these tests do not mount.
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => search,
}))

vi.mock('../../hooks/use-legislation', () => ({
  useLegislationStatusCounts: vi.fn(() => ({ data: {}, isError: false })),
  useLegislationFreshness: vi.fn(() => ({ data: undefined, isError: false })),
}))

type Read = (view: LegalAnalyticsView, args: LegalAnalyticsArgs) => Promise<unknown> | undefined

/** What a test answers itself; any other read is the mock lane's (the committed server answers). */
let intercept: Read = () => undefined
const calls: { readonly view: LegalAnalyticsView; readonly args: LegalAnalyticsArgs }[] = []

vi.mock('../../api/legal-analytics-api', async () => {
  const live = await vi.importActual<typeof import('../../api/legal-analytics-api.live')>('../../api/legal-analytics-api.live')
  const mock = await vi.importActual<typeof import('../../api/legal-analytics-api.mock')>('../../api/legal-analytics-api.mock')
  return {
    LegalAnalyticsError: live.LegalAnalyticsError,
    LEGAL_ANALYTICS_UNAVAILABLE: live.LEGAL_ANALYTICS_UNAVAILABLE,
    // the unit tests run on the mock lane
    isLegalAnalyticsMock: () => true,
    fetchLegalAnalytics: vi.fn((view: LegalAnalyticsView, args: LegalAnalyticsArgs) => {
      calls.push({ view, args })
      return intercept(view, args) ?? mock.fetchLegalAnalyticsMock(view, args)
    }),
  }
})

const { LegalAnalyticsError } = await import('../../api/legal-analytics-api')
const { fetchLegalAnalyticsMock } = await import('../../api/legal-analytics-api.mock')
const { LegislationAnalyticsPage } = await import('../legislation-analytics-page')

const actsCalls = () => calls.filter((call) => call.view === 'acts').map((call) => call.args.cursor ?? null)
const viewsRead = () => [...new Set(calls.map((call) => call.view))].sort()

/** The acts tab, opened from the address. */
async function actsTab() {
  search = { vedere: 'acte' }
  render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
  return screen.findByRole('tabpanel', { name: 'Actele' })
}

/** The acts view's first page, with a next page to ask for. */
async function firstPage() {
  const page = await fetchLegalAnalyticsMock('acts', {})
  return { ...page, data: { ...page.data, next: 'cursor-1' } }
}

describe('the analysis page and its reads', () => {
  beforeEach(() => {
    search = {}
    calls.length = 0
    intercept = () => undefined
    authValue = SIGNED_IN
  })

  it('reads the head, the summary, the chart and the years for a question; the acts and the links only on their tabs', async () => {
    const page = render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    await screen.findByRole('button', { name: 'stabilesc reguli' })
    await waitFor(() => expect(viewsRead()).toEqual(['breakdown', 'head', 'series', 'summary']))
    expect(calls).toContainEqual({ view: 'series', args: { lens: 'felul' } })
    page.unmount()

    calls.length = 0
    search = { vedere: 'acte', an: '2020' }
    const acts = render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    await screen.findByRole('tabpanel', { name: 'Actele' })
    await waitFor(() => expect(viewsRead()).toEqual(['acts', 'head', 'series', 'summary']))
    // the years band reads every year; the acts, the question's own period
    expect(calls).toContainEqual({ view: 'series', args: { lens: 'felul' } })
    expect(calls).toContainEqual({ view: 'acts', args: { from: 2020, to: 2020, order: 'amended' } })
    acts.unmount()

    calls.length = 0
    search = { vedere: 'legaturi' }
    render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    await screen.findByRole('tabpanel', { name: 'Legături' })
    await waitFor(() => expect(viewsRead()).toEqual(['head', 'links', 'series', 'summary']))
  })

  it('never shows the previous question\'s figures under a new question while its answer loads', async () => {
    let answerStock: (value: unknown) => void = () => undefined
    intercept = (view, args) =>
      view === 'summary' && args.population === 'stock' ? new Promise((resolve) => (answerStock = resolve)) : undefined
    const client = createTestQueryClient()
    const page = render(<LegislationAnalyticsPage />, { queryClient: client })
    // the flow: 227.202 acts in the selection
    await waitFor(() => expect(screen.getByTestId('analysis-figure-acts')).toHaveTextContent('227.202'))

    // the reader switches to the stock; its answer has not arrived
    search = { populatie: 'stoc' }
    page.rerender(<LegislationAnalyticsPage />)
    await waitFor(() => expect(calls.some((call) => call.view === 'summary' && call.args.population === 'stock')).toBe(true))
    // nothing of the flow's answer stands under the stock's headline
    expect(screen.getByTestId('analysis-figure-acts')).not.toHaveTextContent('227.202')

    answerStock(await fetchLegalAnalyticsMock('summary', { population: 'stock' }))
    await waitFor(() => expect(screen.getByTestId('analysis-figure-acts')).toHaveTextContent('46.535'))
  })

  it('keeps the bands that answered when the head fails, and says what failed', async () => {
    intercept = (view) => (view === 'head' ? Promise.reject(new LegalAnalyticsError('failed', 'boom', 500)) : undefined)
    render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    await waitFor(() => expect(screen.getByTestId('analysis-figure-acts')).toHaveTextContent('227.202'))
    expect(await screen.findByRole('button', { name: 'stabilesc reguli' })).toBeInTheDocument()
    expect(await screen.findByText('Nu am putut încărca această parte a analizei.', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText('Analiza se pregătește')).not.toBeInTheDocument()
  })

  it('says an empty selection in words, never as 0,0%', async () => {
    intercept = (view, args) =>
      view === 'summary'
        ? fetchLegalAnalyticsMock('summary', args).then((answer) => ({
            ...answer,
            data: { ...answer.data, total: 0, uncertain: 0, unplaced: 0, withText: 0, withVersions: 0, felul: [] },
          }))
        : undefined
    render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    expect(await screen.findByText('Niciun act nu se potrivește cu această întrebare. Scoate un filtru.')).toBeInTheDocument()
    expect(screen.queryByText('0,0%')).not.toBeInTheDocument()
  })

  it('starts the acts list again from its first page when the server refuses the cursor', async () => {
    let refusals = 0
    intercept = (view, args) => {
      if (view !== 'acts') return undefined
      if (args.cursor === undefined) return firstPage()
      refusals += 1
      return Promise.reject(new LegalAnalyticsError('invalid', 'the cursor belongs to another layer', 400, 'cursor'))
    }
    const acts = await actsTab()
    fireEvent.click(await within(acts).findByRole('button', { name: 'Mai multe acte' }))
    // first page, the refused cursor, then the first page again: the same cursor is not sent twice
    await waitFor(() => expect(actsCalls()).toEqual([null, 'cursor-1', null]))
    expect(refusals).toBe(1)
    expect(await within(acts).findAllByRole('link')).not.toHaveLength(0)
    expect(screen.queryByText(/Întrebarea nu se potrivește/)).not.toBeInTheDocument()
  })

  it('hides the listed acts when a refetch of the list fails', async () => {
    const client = createTestQueryClient()
    search = { vedere: 'acte' }
    render(<LegislationAnalyticsPage />, { queryClient: client })
    const acts = await screen.findByRole('tabpanel', { name: 'Actele' })
    expect((await within(acts).findAllByRole('link')).length).toBeGreaterThan(0)
    intercept = (view) => (view === 'acts' ? Promise.reject(new LegalAnalyticsError('failed', 'boom', 500)) : undefined)
    await client.refetchQueries({ queryKey: ['legal', 'analytics', 'acts', 'paged'] }).catch(() => undefined)
    await waitFor(() => expect(within(acts).queryAllByRole('link')).toHaveLength(0), { timeout: 8000 })
    expect(within(acts).queryByRole('button', { name: 'Mai multe acte' })).not.toBeInTheDocument()
    expect(within(acts).getByText('Nu am putut încărca această parte a analizei.')).toBeInTheDocument()
  })

  it('prints a share that rounds to 100% without being it as its bound', async () => {
    intercept = (view, args) =>
      view === 'summary'
        ? fetchLegalAnalyticsMock('summary', args).then((answer) => ({ ...answer, data: { ...answer.data, total: 10_000, withVersions: 9_999 } }))
        : undefined
    render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })
    const tile = await screen.findByTestId('analysis-figure-versions')
    await waitFor(() => expect(tile).toHaveTextContent('>99,9%'))
    expect(tile).not.toHaveTextContent('100')
  })

  it('keeps the acts already listed when the next page fails', async () => {
    intercept = (view, args) => {
      if (view !== 'acts') return undefined
      if (args.cursor === undefined) return firstPage()
      // a rate limit: refused, and not retried
      return Promise.reject(new LegalAnalyticsError('failed', 'too many requests', 429))
    }
    const acts = await actsTab()
    const listed = (await within(acts).findAllByRole('link')).length
    expect(listed).toBeGreaterThan(0)
    fireEvent.click(within(acts).getByRole('button', { name: 'Mai multe acte' }))
    expect(await within(acts).findByText(/Următoarele acte nu s-au încărcat/)).toBeInTheDocument()
    expect(within(acts).getAllByRole('link')).toHaveLength(listed)
    // one request for the next page, not three
    expect(actsCalls()).toEqual([null, 'cursor-1'])
    expect(within(acts).getByRole('button', { name: 'Mai multe acte' })).toBeEnabled()
  })

  it('offers an anonymous visitor the sign-in control where „Mai multe acte" was, and reads no next page', async () => {
    authValue = ANONYMOUS
    intercept = (view, args) => (view === 'acts' && args.cursor === undefined ? firstPage() : undefined)
    const acts = await actsTab()
    expect((await within(acts).findAllByRole('link')).length).toBeGreaterThan(0)
    expect(await within(acts).findByTestId('sign-in-to-see-more')).toBeInTheDocument()
    expect(within(acts).queryByRole('button', { name: 'Mai multe acte' })).not.toBeInTheDocument()
    expect(actsCalls()).toEqual([null])
  })

  it('keeps the acts and does not start over when the API refuses the next page to the visitor', async () => {
    intercept = (view, args) => {
      if (view !== 'acts') return undefined
      if (args.cursor === undefined) return firstPage()
      return Promise.reject(new ApiAuthRequiredError())
    }
    const acts = await actsTab()
    const listed = (await within(acts).findAllByRole('link')).length
    fireEvent.click(within(acts).getByRole('button', { name: 'Mai multe acte' }))
    // a session the API no longer accepts: sign in again
    expect(await within(acts).findByRole('button', { name: /Autentifică-te din nou/ })).toBeInTheDocument()
    expect(within(acts).getAllByRole('link')).toHaveLength(listed)
    expect(within(acts).queryByText(/Următoarele acte nu s-au încărcat/)).not.toBeInTheDocument()
    expect(within(acts).queryByRole('button', { name: 'Mai multe acte' })).not.toBeInTheDocument()
    // the refused cursor once: neither retried nor followed by the first page again
    expect(actsCalls()).toEqual([null, 'cursor-1'])
  })
})
