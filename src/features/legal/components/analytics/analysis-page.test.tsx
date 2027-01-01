import type { ReactNode } from 'react'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { LegalAnalyticsArgs, LegalAnalyticsView } from '@/schemas/legal-analytics'
import { DEFAULT_QUESTION, searchOfQuestion } from '../../lib/analytics-question'

// a Romanian page: its numbers as Romanian writes them (the test Lingui's own locale is "en")
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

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
const { LegalAnalyticsError } = await import('../../api/legal-analytics-api')
const { legislationAnalyticsFixture } = await import('../../mocks/fixtures/legislation-analytics')

/** The fixture's layer: built on 24 November 2026 on the corpus of 21 November, the last year it serves is 2026. */
const LAYER_DATE = 'Strat calculat pe November 24, 2026'
const INCOMPLETE = '2026: an incomplet (strat calculat pe November 24, 2026)'
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
const { LegislationAnalyticsPage } = await import('../legislation-analytics-page')
const { PhraseBeforeHead } = await import('./analysis-head')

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

    it('opens an old #acte link\'s order on the acts, the anchor on the tabs\' row', async () => {
      search = { ordine: 'citari' }
      renderPage()
      await screen.findByRole('tab', { name: 'Actele', selected: true })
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
    expect(await screen.findByText('Perioada lasă deoparte 27.285 de acte fără număr sau an din această selecție.')).toBeInTheDocument()
  })

  describe('dates the figures by the layer, never by the corpus', () => {
    it('names the layer\'s date in the head, and reads no corpus frontier', async () => {
      renderPage()
      const date = await screen.findByText(LAYER_DATE)
      expect(date.parentElement).toHaveTextContent(`${LAYER_DATE} · Portal Legislativ`)
      expect(useLegislationFreshness).not.toHaveBeenCalled()
    })

    it('marks the year of the layer\'s corpus as incomplete in the band\'s note, its bar and the readout', async () => {
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByText(new RegExp(`^${literal(INCOMPLETE)}\\.`, 'u'))).toBeInTheDocument()
      const last = within(band).getByRole('button', { name: new RegExp(`· ${literal(INCOMPLETE)}$`, 'u') })
      expect(last.querySelector('[aria-hidden="true"]')).toHaveClass('outline-dashed')
      fireEvent.mouseEnter(last)
      expect(within(band).getByText(new RegExp(`· ${literal(INCOMPLETE)}$`, 'u'), { selector: 'p' })).toBeInTheDocument()
    })

    it('names the layer\'s own build date, never the corpus release\'s, in the head, the band and the source', async () => {
      intercept = (view, args) =>
        view === 'head'
          ? fetchLegalAnalyticsMock('head', args).then((answer) => ({
              ...answer,
              data: { ...answer.data, layer: { ...answer.data.layer, builtAt: '2026-12-03T09:00:00Z', releaseBuiltAt: '2026-11-01T09:00:00Z' } },
            }))
          : undefined
      renderPage()
      const date = await screen.findByText('Strat calculat pe December 3, 2026')
      expect(date.parentElement).toHaveTextContent('Strat calculat pe December 3, 2026 · Portal Legislativ')
      expect(await screen.findByText(/^2026: an incomplet \(strat calculat pe December 3, 2026\)\./u)).toBeInTheDocument()
      expect(screen.getByText(/stratul de analiză \S+, calculat pe December 3, 2026/u)).toBeInTheDocument()
      expect(screen.queryByText(/November 1, 2026/u)).not.toBeInTheDocument()
    })

    it('keeps the year incomplete for a layer computed in January on the same corpus, and whole on a corpus of January', async () => {
      const computedInJanuary = (releaseBuiltAt: string) => (view: LegalAnalyticsView, args: LegalAnalyticsArgs) =>
        view === 'head'
          ? fetchLegalAnalyticsMock('head', args).then((answer) => ({ ...answer, data: { ...answer.data, layer: { ...answer.data.layer, builtAt: '2027-01-09T09:00:00Z', releaseBuiltAt } } }))
          : undefined
      intercept = computedInJanuary('2026-11-21T17:19:17Z')
      const page = renderPage()
      expect(await screen.findByText(/^2026: an incomplet \(strat calculat pe January 9, 2027\)\./u)).toBeInTheDocument()
      page.unmount()
      intercept = computedInJanuary('2027-01-08T09:00:00Z')
      renderPage()
      await screen.findByText('Strat calculat pe January 9, 2027')
      await yearsBand()
      expect(screen.queryByText(/an incomplet/u)).not.toBeInTheDocument()
    })

    it('names the incomplete year in the in-time chart\'s legend', async () => {
      search = { forma: 'timp' }
      renderPage()
      expect(await screen.findByText(INCOMPLETE)).toBeInTheDocument()
    })

    it('warns of the incomplete year only for a period that includes it', async () => {
      search = { an: '2024-2026' }
      renderPage()
      fireEvent.click(await screen.findByRole('button', { name: 'Atenționări: 2' }))
      expect(await screen.findByText('2026 e un an incomplet (strat calculat pe November 24, 2026).')).toBeInTheDocument()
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

  describe('the review points', () => {
    it('reads every answer again when the table\'s layer is not the head\'s', async () => {
      let first = true
      intercept = (view, args) => {
        if (view !== 'breakdown' || !first) return undefined
        first = false
        return fetchLegalAnalyticsMock('breakdown', args).then((answer) => ({ ...answer, layer: { ...answer.layer, layerId: '5' } }))
      }
      renderPage()
      await waitFor(() => expect(readsOf('head').length).toBeGreaterThan(1))
    })

    it('gives the families\' remainders no share of an empty table', async () => {
      search = { vedere: 'familie' }
      intercept = (view, args) => (view === 'breakdown' ? fetchLegalAnalyticsMock('breakdown', args).then((answer) => ({ ...answer, data: { ...answer.data, rows: [], total: 0, rest: 0 } })) : undefined)
      renderPage()
      const line = await screen.findByText(/Familiile grupează emitenții după o listă verificată\./u)
      expect(line).not.toHaveTextContent('%')
    })

    it('says an empty acts list in words, never „1–0"', async () => {
      search = { vedere: 'acte' }
      intercept = (view, args) => (view === 'acts' ? fetchLegalAnalyticsMock('acts', args).then((page) => ({ ...page, data: { ...page.data, rows: [], total: 0, hidden: 0, next: null } })) : undefined)
      renderPage()
      const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
      expect(await within(panel).findByText('Niciun act de afișat.')).toBeInTheDocument()
      expect(panel).not.toHaveTextContent('1–0')
    })

    it('counts a year\'s acts as Romanian says them', async () => {
      intercept = (view, args) =>
        view === 'series'
          ? fetchLegalAnalyticsMock('series', args).then((answer) => ({
              ...answer,
              data: { ...answer.data, years: [{ year: 2020, acts: [1] }, { year: 2021, acts: [2] }, { year: 2022, acts: [20] }], unknownYear: 0 },
            }))
          : undefined
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByRole('button', { name: '2020: 1 act' })).toBeInTheDocument()
      expect(within(band).getByRole('button', { name: '2021: 2 acte' })).toBeInTheDocument()
      const fullest = within(band).getByRole('button', { name: '2022: 20 de acte' })
      fireEvent.mouseEnter(fullest)
      expect(within(band).getByText('2022: 20 de acte', { selector: 'p' })).toBeInTheDocument()
      expect(screen.getByTestId('analysis-figure-year')).toHaveTextContent('20 de acte')
    })

    it('says of a year under the pointer what its bar says now, after the selection changed', async () => {
      let laws = 300
      intercept = (view, args) => (view === 'series' ? fetchLegalAnalyticsMock('series', args).then((answer) => ({ ...answer, data: { ...answer.data, years: [{ year: 2020, acts: [laws] }, { year: 2021, acts: [2] }], unknownYear: 0 } })) : undefined)
      const queryClient = createTestQueryClient()
      render(<LegislationAnalyticsPage />, { queryClient })
      const band = await yearsBand()
      fireEvent.focus(within(band).getByRole('button', { name: '2020: 300 de acte' }))
      expect(within(band).getByText('2020: 300 de acte', { selector: 'p' })).toBeInTheDocument()
      laws = 5000
      await act(async () => void (await queryClient.refetchQueries()))
      expect(await within(band).findByRole('button', { name: '2020: 5.000 de acte' })).toBeInTheDocument()
      expect(within(band).getByText('2020: 5.000 de acte', { selector: 'p' })).toBeInTheDocument()
    })

    it('still marks the incomplete year when the head failed and the years answered', async () => {
      // In whatever order the years come, a stray one among them.
      intercept = (view, args) => {
        if (view === 'head') return Promise.reject(new LegalAnalyticsError('invalid', 'refused', 400))
        if (view !== 'series') return undefined
        return fetchLegalAnalyticsMock('series', args).then((answer) => ({ ...answer, data: { ...answer.data, years: [{ year: 2999, acts: [1] }, ...[...answer.data.years].reverse()] } }))
      }
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByText(new RegExp(`^${literal(INCOMPLETE)}\\.`, 'u'))).toBeInTheDocument()
      expect(within(band).getByRole('button', { name: new RegExp(`· ${literal(INCOMPLETE)}$`, 'u') })).toBeInTheDocument()
    })

    it('says the fullest year is unknown when the years read failed, never a loading bar', async () => {
      intercept = (view) => (view === 'series' ? Promise.reject(new LegalAnalyticsError('invalid', 'refused', 400)) : undefined)
      renderPage()
      await waitFor(() => expect(screen.getByTestId('analysis-figure-year')).toHaveTextContent('—'))
      expect(screen.getByTestId('analysis-figure-year').querySelector('.animate-pulse')).toBeNull()
    })

    it('lets a phone reader change the acts\' order, and names each act\'s year on its phone line', async () => {
      search = { vedere: 'acte' }
      renderPage()
      const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
      const order = within(panel).getByRole('combobox', { name: 'Ordonează după' })
      expect(order).toHaveClass('min-h-11', 'text-base')
      expect(order.parentElement).toHaveClass('sm:hidden')
      expect(within(order).getAllByRole('option').map((option) => option.textContent)).toEqual(['Modificări', 'Decizii', 'Versiuni', 'Citări', 'An'])
      fireEvent.change(order, { target: { value: 'citari' } })
      expect(written({ vedere: 'acte' })).toEqual({ vedere: 'acte', ordine: 'citari' })
      const link = await within(panel).findByRole('link', { name: 'HG nr. 1359/2001' })
      expect((link.closest('tr') as HTMLElement).querySelector('.sm\\:hidden')).toHaveTextContent(/ · an (\d{4}|—)$/u)
    })

    it('asks the API for the order in the address and lists its answer\'s first row first', async () => {
      const rows = legislationAnalyticsFixture.acts.data.rows
      const last = rows[rows.length - 1]
      expect(last?.citation).not.toBe(rows[0]?.citation)
      search = { vedere: 'acte', ordine: 'citari' }
      intercept = (view, args) =>
        view === 'acts' && args.order === 'cited' ? fetchLegalAnalyticsMock('acts', args).then((page) => ({ ...page, data: { ...page.data, rows: [...page.data.rows].reverse() } })) : undefined
      renderPage()
      const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
      expect(within(panel).getByRole('columnheader', { name: /Citări/ })).toHaveAttribute('aria-sort', 'descending')
      await waitFor(() => expect(readsOf('acts')).toContainEqual({ order: 'cited' }))
      const [, firstRow] = await within(panel).findAllByRole('row')
      expect(within(firstRow as HTMLElement).getByRole('link')).toHaveTextContent(last?.citation ?? '')
    })
  })

  describe('reached by keyboard and on a phone', () => {
    it('labels the quick filter in the reader\'s language and says once what its counts are', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      fireEvent.click(screen.getByRole('button', { name: 'Adaugă un filtru' }))
      expect(await screen.findByRole('combobox', { name: 'Adaugă un filtru' })).toBeInTheDocument()
      expect(screen.getByRole('listbox', { name: 'Filtre' })).toBeInTheDocument()
      expect(screen.getAllByText('Cifrele de lângă opțiuni: acte din tot ce s-a publicat, fără filtre.')).toHaveLength(1)
    })

    it('returns the focus to „Filtre" when nothing had the focus as the filters opened', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      const filters = screen.getByRole('button', { name: /^Filtre/ })
      // as Safari does: a clicked button is not focused, so the page itself had the focus
      ;(document.activeElement as HTMLElement | null)?.blur()
      expect(document.activeElement).toBe(document.body)
      fireEvent.click(filters)
      fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(filters).toHaveFocus()
    })

    it('returns the focus to the control that opened the filters, or to „Filtre" when that control is gone', async () => {
      search = { emitent: 'Guvernul' }
      const page = renderPage()
      await screen.findByText(LAYER_DATE)
      const phrase = screen.getByText('de la Guvernul')
      phrase.focus()
      fireEvent.click(phrase)
      fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(phrase).toHaveFocus()
      // opened from the phrase, which is gone when the sheet closes: the focus goes to „Filtre"
      phrase.focus()
      fireEvent.click(phrase)
      await screen.findByRole('dialog')
      search = {}
      page.rerender(<LegislationAnalyticsPage />)
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: /^Filtre/ })).toHaveFocus()
    })

    it('gives the period\'s trigger and the menus\' rows 44 px below sm, and keeps #acte clear of the pinned bar', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      const period = screen.getByRole('button', { name: /^Perioada:/ })
      expect(period).toHaveClass('min-h-11', 'sm:min-h-0')
      fireEvent.click(period)
      expect(await screen.findByRole('button', { name: '2026' })).toHaveClass('min-h-11')
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
      fireEvent.click(screen.getByRole('button', { name: 'Întrebări' }))
      expect(await screen.findByRole('button', { name: 'Cine modifică ce?' })).toHaveClass('min-h-11')
      expect(document.getElementById('acte')).toHaveClass('scroll-mt-14')
    })
  })

  describe('the texts of the data review', () => {
    it('says what the stock holds, and what the sheet\'s counts are, truthfully', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/ }))
      const sheet = await screen.findByRole('dialog')
      expect(
        within(sheet).getByText(
          '„Legislația așa cum este”: actele care stau singure, încadrate ferm, de cinci feluri: reguli noi, norme de aplicare, parametri periodici, acorduri internaționale, organizarea instituțiilor. Definiție provizorie; starea (în vigoare, abrogat) nu e un filtru aici.',
        ),
      ).toBeInTheDocument()
      // the stock's count is the stock, not „everything published, unfiltered"
      expect(within(sheet).queryByText('Cifrele de lângă opțiuni: acte din tot ce s-a publicat, fără filtre.')).not.toBeInTheDocument()
      expect(within(sheet).getByText('Cifrele de lângă opțiuni: acte fără niciun filtru, din tot ce s-a publicat; la „Legislația așa cum este”, actele din stoc.')).toBeInTheDocument()
    })

    it('counts the acts off the years chart and in the acts list with the plural', async () => {
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByText(/27\.285 de acte fără număr sau an nu sunt pe grafic\./u)).toBeInTheDocument()
      // the fixture's acts before 1990: 300, which Romanian counts with „de"
      const before = legislationAnalyticsFixture.series.data.years.filter((row) => row.year < 1990).reduce<number>((sum, row) => sum + row.acts.reduce<number>((a, b) => a + b, 0), 0)
      expect(before).toBe(300)
      expect(within(band).getByText(/300 de acte dinainte de 1990 nu sunt pe grafic\./u)).toBeInTheDocument()
    })

    it('counts the acts list\'s total with the plural', async () => {
      search = { vedere: 'acte' }
      intercept = (view, args) => (view === 'acts' ? fetchLegalAnalyticsMock('acts', args).then((page) => ({ ...page, data: { ...page.data, total: 1_000 } })) : undefined)
      renderPage()
      const panel = await screen.findByRole('tabpanel', { name: 'Actele' })
      expect(await within(panel).findByText(/^1–\d+ din 1\.000 de acte, după modificări\./u)).toBeInTheDocument()
    })
  })

  describe('the whole-branch review\'s points', () => {
    it('offers no filter control that does nothing while the head is missing, and never opens the sheet unasked', async () => {
      search = { emitent: 'Guvernul' }
      let answerHead: (value: unknown) => void = () => undefined
      intercept = (view) => (view === 'head' ? new Promise((resolve) => (answerHead = resolve)) : undefined)
      renderPage()
      await waitFor(() => expect(readsOf('head').length).toBe(1))
      expect(screen.getByRole('button', { name: /^Filtre/ })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Adaugă un filtru' })).toBeDisabled()
      // why, for assistive technology
      const loading = 'Filtrele sunt disponibile după ce se citesc datele analizei.'
      expect(screen.getByRole('button', { name: /^Filtre/ })).toHaveAccessibleDescription(loading)
      expect(screen.getByRole('button', { name: 'Adaugă un filtru' })).toHaveAccessibleDescription(loading)
      // the phrase's opening is not there yet, its ✕ is: removing a filter needs no head
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('de la Guvernul')
      expect(screen.queryByRole('button', { name: 'de la Guvernul' })).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Scoate „de la Guvernul”' }))
      expect(written({ emitent: 'Guvernul' })).toEqual({})
      navigateMock.mockReset()
      fireEvent.click(screen.getByText('de la Guvernul'))
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/ }))
      answerHead(await fetchLegalAnalyticsMock('head', {}))
      await screen.findByText(LAYER_DATE)
      expect(screen.getByRole('button', { name: /^Filtre/ })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'de la Guvernul' })).toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('names the ✕ before the head with the caller\'s label, the one the phrase has once the head is read', () => {
      const onRemove = vi.fn()
      // the caller writes the label as `HeadlinePhrase`'s, so the catalogue keeps one message for both
      render(<PhraseBeforeHead text="de la Guvernul" removeLabel="Scoate „de la Guvernul”" onRemove={onRemove} />)
      fireEvent.click(screen.getByRole('button', { name: 'Scoate „de la Guvernul”' }))
      expect(onRemove).toHaveBeenCalledTimes(1)
      render(<PhraseBeforeHead text="de la Guvernul" removeLabel="the caller's own label" onRemove={onRemove} />)
      expect(screen.getByRole('button', { name: "the caller's own label" })).toBeInTheDocument()
    })

    it('ties the disabled filters to the head\'s failure when the head failed', async () => {
      intercept = (view) => (view === 'head' ? Promise.reject(new LegalAnalyticsError('invalid', 'refused', 400)) : undefined)
      renderPage()
      const problem = 'Întrebarea nu se potrivește cu datele publicate (un filtru necunoscut). Scoate filtrele și încearcă din nou.'
      await waitFor(() => expect(screen.getByRole('button', { name: /^Filtre/ })).toHaveAccessibleDescription(problem))
      expect(screen.getByRole('button', { name: 'Adaugă un filtru' })).toHaveAccessibleDescription(problem)
    })

    it('clamps a long issuer name to two lines in the quick filter, the whole name kept', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      fireEvent.click(screen.getByRole('button', { name: 'Adaugă un filtru' }))
      const lineage = legislationAnalyticsFixture.head.data.issuers[0]?.lineage ?? ''
      const name = await screen.findByText(lineage)
      expect(name).toHaveClass('line-clamp-2', 'break-words')
      expect(name).toHaveAttribute('title', lineage)
    })

    it('names the issuer search', async () => {
      renderPage()
      await screen.findByText(LAYER_DATE)
      fireEvent.click(screen.getByRole('button', { name: /^Filtre/ }))
      expect(within(await screen.findByRole('dialog')).getByRole('textbox', { name: 'Caută un emitent' })).toBeInTheDocument()
    })

    it('draws the issuers\' row of acts without an issuer as a row, not a button', async () => {
      search = { vedere: 'emitent' }
      renderPage()
      expect(await screen.findByText('fără emitent')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'fără emitent' })).not.toBeInTheDocument()
    })

    it('gives the way back to Legislație a 44 px target on a phone', () => {
      renderPage()
      expect(screen.getByRole('link', { name: 'Legislație' })).toHaveClass('min-h-11', 'sm:min-h-0')
    })

    it('counts a stray year after the axis apart from the acts before it', async () => {
      intercept = (view, args) =>
        view === 'series' ? fetchLegalAnalyticsMock('series', args).then((answer) => ({ ...answer, data: { ...answer.data, years: [...answer.data.years, { year: 2999, acts: [5, 0, 0, 0, 0, 0] }] } })) : undefined
      renderPage()
      const band = await yearsBand()
      expect(within(band).getByText(/300 de acte dinainte de 1990 nu sunt pe grafic\./u)).toBeInTheDocument()
      expect(within(band).getByText(/5 acte datate după 2026 nu sunt pe grafic\./u)).toBeInTheDocument()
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
