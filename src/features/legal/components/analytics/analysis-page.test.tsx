import type { ReactNode } from 'react'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { LegalAnalyticsArgs, LegalAnalyticsView } from '@/schemas/legal-analytics'
import { DEFAULT_QUESTION, searchOfQuestion } from '../../lib/analytics-question'

let search: Record<string, unknown> = {}
const navigateMock = vi.fn()

const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'user-1' }, signOut: async () => {} }

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => SIGNED_IN,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigateMock,
  useSearch: () => search,
}))

vi.mock('../../hooks/use-legislation', () => ({
  // the data run to 20 November 2026: the last year is a part of a year
  useLegislationFreshness: vi.fn(() => ({ data: { latestIssueDate: '2026-11-20', latestEffectiveChangeDate: '2026-11-25' }, isPending: false, isError: false })),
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
    isLegalAnalyticsMock: () => true,
    fetchLegalAnalytics: vi.fn((view: LegalAnalyticsView, args: LegalAnalyticsArgs) => {
      calls.push({ view, args })
      return intercept(view, args) ?? mock.fetchLegalAnalyticsMock(view, args)
    }),
  }
})

const { fetchLegalAnalyticsMock } = await import('../../api/legal-analytics-api.mock')
const { useLegislationFreshness } = await import('../../hooks/use-legislation')

/** The fixture's layer: built on 24 November 2026, the last year it serves is 2026. */
const LAYER_DATE = 'Strat calculat pe November 24, 2026'
const IN_PROGRESS = '2026: an în curs (strat calculat pe November 24, 2026)'
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
const { LegislationAnalyticsPage } = await import('../legislation-analytics-page')

const renderPage = () => render(<LegislationAnalyticsPage />, { queryClient: createTestQueryClient() })

/** The address the last control wrote, over the address it was written on. */
function written(previous: Record<string, unknown> = {}): Record<string, unknown> {
  const call = navigateMock.mock.calls[navigateMock.mock.calls.length - 1]?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> } | undefined
  if (!call) throw new Error('nothing was written')
  return call.search(previous)
}

const readsOf = (view: LegalAnalyticsView) => calls.filter((call) => call.view === view).map((call) => call.args)

/** The years band, once its bars are drawn. */
async function yearsBand() {
  const band = await screen.findByRole('region', { name: 'Actele selecției pe ani' })
  await within(band).findAllByRole('button', { pressed: false })
  return band
}

describe('the analysis page', () => {
  beforeEach(() => {
    search = {}
    calls.length = 0
    intercept = () => undefined
    navigateMock.mockReset()
  })

  describe('reads an address the old page wrote as a sensible view', () => {
    it('opens the issuers at the issuers\' level', async () => {
      search = { vedere: 'emitent' }
      renderPage()
      expect(await screen.findByRole('tab', { name: 'Emitenți', selected: true })).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: /^emitenți/ })).toHaveAttribute('aria-checked', 'true')
      await waitFor(() => expect(readsOf('breakdown')).toContainEqual({ lens: 'issuer', limit: 50 }))
    })

    it('opens a lens the layer does not serve (Temă, Domeniu) on the default tab, with no „în curând"', async () => {
      search = { vedere: 'tema' }
      renderPage()
      expect(await screen.findByRole('tab', { name: 'Ce fac', selected: true })).toBeInTheDocument()
      expect(screen.queryByText(/curând/)).not.toBeInTheDocument()
      expect(screen.queryByText(/temele|domeniile/i)).not.toBeInTheDocument()
    })

    it('crosses the rows with the issuers\' families', async () => {
      search = { forma: 'grila', cu: 'emitent' }
      renderPage()
      expect(await screen.findByRole('button', { name: 'Încrucișat', pressed: true })).toBeInTheDocument()
      await waitFor(() => expect(readsOf('grid')).toContainEqual({ lens: 'felul', by: 'family' }))
    })

    it('keeps the acts within reach of an old #acte link: the anchor is the tabs\' row', async () => {
      search = { ordine: 'citari' }
      renderPage()
      await screen.findByRole('tab', { name: 'Ce fac', selected: true })
      const anchor = document.getElementById('acte')
      expect(anchor).toHaveAttribute('role', 'tablist')
      expect(within(anchor as HTMLElement).getByRole('tab', { name: 'Actele' })).toBeInTheDocument()
    })
  })

  it('says an empty selection with dashes, never 0,0%, and still draws the years\' axis', async () => {
    intercept = (view, args) => {
      if (view === 'summary') {
        return fetchLegalAnalyticsMock('summary', args).then((answer) => ({ ...answer, data: { ...answer.data, total: 0, uncertain: 0, unplaced: 0, withText: 0, withVersions: 0, felul: [] } }))
      }
      if (view === 'series') return fetchLegalAnalyticsMock('series', args).then((answer) => ({ ...answer, data: { ...answer.data, years: [], unknownYear: 0 } }))
      return undefined
    }
    renderPage()
    expect(await screen.findByText('Niciun act nu se potrivește cu această întrebare. Scoate un filtru.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('analysis-figure-year')).toHaveTextContent('—'))
    expect(screen.getByTestId('analysis-figure-rules')).toHaveTextContent('—')
    expect(screen.getByTestId('analysis-figure-versions')).toHaveTextContent('—')
    expect(screen.queryByText(/0,0%/)).not.toBeInTheDocument()
    // one bar a year from 1990 to the layer's last year (2026), all empty
    const band = await yearsBand()
    expect(within(band).getAllByRole('button', { pressed: false })).toHaveLength(37)
  })

  it('turns the marker amber when a period leaves undated acts aside, and says how many', async () => {
    search = { an: '2015-2020' }
    renderPage()
    const marker = await screen.findByRole('button', { name: 'Atenționări: 1' })
    expect(marker.className).toContain('text-amber-700')
    fireEvent.click(marker)
    expect(await screen.findByText('Perioada lasă deoparte 27.285 acte fără an din această selecție.')).toBeInTheDocument()
  })

  describe('dates the figures by the layer, never by the corpus', () => {
    it('names the layer\'s date in the head, and reads no corpus frontier', async () => {
      renderPage()
      const date = await screen.findByText(LAYER_DATE)
      expect(date.parentElement).toHaveTextContent(`${LAYER_DATE} · Portal Legislativ`)
      expect(useLegislationFreshness).not.toHaveBeenCalled()
    })

    it('marks the layer\'s last year as in progress in the band\'s note, its bar and the readout', async () => {
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByText(new RegExp(`^${literal(IN_PROGRESS)}\\.`, 'u'))).toBeInTheDocument()
      const last = within(band).getByRole('button', { name: new RegExp(`· ${literal(IN_PROGRESS)}$`, 'u') })
      expect(last.querySelector('[aria-hidden="true"]')).toHaveClass('outline-dashed')
      fireEvent.mouseEnter(last)
      expect(within(band).getByText(new RegExp(`· ${literal(IN_PROGRESS)}$`, 'u'), { selector: 'p' })).toBeInTheDocument()
    })

    it('names the year in progress in the in-time chart\'s legend', async () => {
      search = { forma: 'timp' }
      renderPage()
      expect(await screen.findByText(IN_PROGRESS)).toBeInTheDocument()
    })

    it('warns of the year in progress only for a period that includes it', async () => {
      search = { an: '2024-2026' }
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'Atenționări: 2' }))
      expect(await screen.findByText('2026 e un an în curs (strat calculat pe November 24, 2026).')).toBeInTheDocument()
    })
  })

  describe('says what a tab\'s rows are, as the data review worded it', () => {
    it('on the types: unrecognised is not „no declared type"', async () => {
      search = { vedere: 'tip' }
      renderPage()
      expect(
        await screen.findByText(/Tipul normalizat al actului\. „Tip nerecunoscut”: acte al căror tip din sursă nu e unul dintre tipurile normalizate \(mai ales „doc” și „raport”, plus câteva tipuri scrise greșit\)\./u),
      ).toBeInTheDocument()
    })

    it('on the families: no issuer means neither written nor derived', async () => {
      search = { vedere: 'familie' }
      renderPage()
      expect(
        await screen.findByText(/Familiile grupează emitenții după o listă verificată; \S+ din acte nu au emitent \(nici scris în sursă, nici derivat\), \S+ au un emitent din afara listei\./u),
      ).toBeInTheDocument()
    })
  })

  it('keeps the marker quiet without a period', async () => {
    renderPage()
    await yearsBand()
    expect(screen.getByRole('button', { name: 'Despre aceste cifre' })).toBeInTheDocument()
  })

  it('gives the rules figure its uncertain and unplaced line on the flow only', async () => {
    const page = renderPage()
    await waitFor(() => expect(screen.getByTestId('analysis-figure-rules')).toHaveTextContent('8,2% încadrare nesigură · 2,8% neîncadrate'))
    expect(screen.getByTestId('analysis-figure-rules')).toHaveTextContent('stabilesc reguli (încadrate ferm)')
    page.unmount()
    search = { populatie: 'stoc' }
    renderPage()
    await waitFor(() => expect(screen.getByTestId('analysis-figure-rules')).toHaveTextContent('%'))
    expect(screen.getByTestId('analysis-figure-rules')).not.toHaveTextContent(/nesigur|neîncadrate/)
  })

  describe('writes the question into the address', () => {
    it('a row\'s click filters by it and opens its kinds', async () => {
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'stabilesc reguli' }))
      expect(written()).toEqual({ felul: 'rule-making', fin: '1' })
    })

    it('a phrase\'s ✕ removes its own filter only', async () => {
      search = { familie: 'guvern', emitent: 'Guvernul' }
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'Scoate „de la Guvernul”' }))
      expect(written({ familie: 'guvern', emitent: 'Guvernul' })).toEqual({ familie: 'guvern' })
    })

    it('a year\'s bar sets the period to that year', async () => {
      renderPage()
      const band = await yearsBand()
      fireEvent.click(within(band).getByRole('button', { name: /^2020: / }))
      expect(written()).toEqual({ an: '2020' })
    })

    it('a ready question sets its whole address, the rest of the address kept', async () => {
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'Întrebări' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Cine emite cele mai multe acte?' }))
      expect(written({ an: '2020', tip: 'lege', lang: 'en' })).toEqual({ lang: 'en', vedere: 'familie' })
    })

    it('a tab opens its view; the issuers open on their families', async () => {
      renderPage()
      fireEvent.mouseDown(await screen.findByRole('tab', { name: 'Emitenți' }))
      expect(written()).toEqual({ vedere: 'familie' })
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'Actele' }))
      expect(written({ forma: 'timp' })).toEqual({ vedere: 'acte' })
    })
  })

  it('shows the acts tab on a phone as the name and the ordering figure, the other figures on a line under the name', async () => {
    search = { vedere: 'acte', ordine: 'citari' }
    renderPage()
    const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
    const link = await within(panel).findByRole('link', { name: 'HG nr. 1359/2001' })
    for (const name of ['Modificări', 'Decizii', 'Versiuni', 'An']) {
      const head = within(panel).getByRole('button', { name }).closest('th')
      expect(head).toHaveClass('hidden', 'sm:table-cell')
    }
    expect(within(panel).getByRole('button', { name: 'Citări' }).closest('th')).not.toHaveClass('hidden')
    expect(within(panel).getByText('Ce face').closest('th')).toHaveClass('hidden', 'lg:table-cell')
    const row = link.closest('tr') as HTMLElement
    const phoneLine = row.querySelector('.sm\\:hidden')
    expect(phoneLine).toHaveTextContent(/^modificări .* · decizii .* · versiuni .*$/)
    expect(phoneLine).not.toHaveTextContent('citări')
  })

  it('names the selection in the browser\'s title', async () => {
    search = { tip: 'lege', vedere: 'tip' }
    renderPage()
    await waitFor(() => expect(document.title).toBe('Legile, pe tipuri — Transparenta.eu'))
  })

  it('renders no section tabs: the head has the way back to Legislație', async () => {
    renderPage()
    expect(screen.queryByRole('navigation', { name: 'Paginile legislației' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Legislație' })).toHaveAttribute('href', '/legislation')
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Actele publicate, după ce fac')
  })
})

describe('the analysis page\'s address', () => {
  const ADDRESS_KEYS = Object.keys(searchOfQuestion(DEFAULT_QUESTION))

  beforeEach(() => {
    calls.length = 0
    intercept = () => undefined
    navigateMock.mockReset()
  })

  /** The address as a record of every key the page reads from it. */
  function watchedSearch(values: Record<string, unknown>, read: Set<string>) {
    return new Proxy(values, {
      get(target, key) {
        if (typeof key === 'string') read.add(key)
        return Reflect.get(target, key)
      },
      has(target, key) {
        if (typeof key === 'string') read.add(key)
        return Reflect.has(target, key)
      },
    })
  }

  it('reads only the question\'s keys, on every tab and form', async () => {
    const read = new Set<string>()
    for (const values of [{}, { vedere: 'acte' }, { vedere: 'legaturi' }, { vedere: 'familie', forma: 'grila', cu: 'tip' }, { forma: 'timp', an: '2020' }]) {
      search = watchedSearch(values, read)
      const page = renderPage()
      await screen.findByRole('tablist')
      page.unmount()
    }
    expect(read.size).toBeGreaterThan(0)
    for (const key of read) expect(ADDRESS_KEYS).toContain(key)
  })

  it('keeps the acts\' paging out of the address', async () => {
    // the first page with a next one; the next page, the last, with no row the first had
    intercept = (view, args) =>
      view === 'acts' ? fetchLegalAnalyticsMock('acts', args).then((page) => ({ ...page, data: { ...page.data, ...(args.cursor === undefined ? { next: 'cursor-1' } : { rows: [], next: null }) } })) : undefined
    search = { vedere: 'acte' }
    renderPage()
    const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
    fireEvent.click(await within(panel).findByRole('button', { name: 'Mai multe acte' }))
    await waitFor(() => expect(calls.some((call) => call.view === 'acts' && call.args.cursor === 'cursor-1')).toBe(true))
    expect(navigateMock).not.toHaveBeenCalled()
  })

  it('writes only the question\'s keys', async () => {
    search = {}
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'stabilesc reguli' }))
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Emitenți' }))
    fireEvent.click(screen.getByRole('button', { name: 'În timp' }))
    expect(navigateMock.mock.calls.length).toBeGreaterThanOrEqual(3)
    for (const [arg] of navigateMock.mock.calls as [{ search: (p: Record<string, unknown>) => Record<string, unknown> }][]) {
      for (const key of Object.keys(arg.search({}))) expect(ADDRESS_KEYS).toContain(key)
    }
  })
})
