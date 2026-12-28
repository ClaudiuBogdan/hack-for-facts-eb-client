import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import type { ProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import { buyerDirectCategories, buyerProfile, buyerRecords } from '../../lib/buyer.fixture'
import { ProcurementBuyerPage, type ProcurementBuyerInitialData } from './procurement-buyer-page'
import { recentPeriod, yearPeriod } from '../../lib/profile-period.fixture'
import { CaRecordsOffError, CaTotalsOffError } from '../../api/procurement-contract-award-api'
import { mapBuyerContractAwards, mapBuyerContractAwardTotals } from '../../lib/contract-award-model'
import { rawAwards, rawRow, rawTotals } from '../../lib/contract-award.fixture'

/**
 * The institution page's contract, as far as a unit test holds it: what the
 * loader read is in the HTML the server sends — the institution named by its
 * place, the period in a sentence, the figures, the firms by their buckets —
 * in the owner's band order; each choice written to the URL with its default
 * left out; every supplier named as the API serves it, a reserved group never
 * named as a firm nor linked, and no person's code in any address.
 */

const navigate = vi.fn()
/** The language of the page's address: Romanian unless a test says otherwise. */
const address = vi.hoisted(() => ({ locale: 'ro' }))

vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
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
  }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return (
      <a href={href} data-search={JSON.stringify(search ?? {})} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => navigate,
  useLocation: () => ({ hash: '' }),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

// The page's reads never land here: what it shows is what the loader seeded. The direct purchases by category are the
// browser's own read, after the profile: each test says how it ends (by default, never).
const directCategories = vi.hoisted(() => vi.fn())
const profileRead = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-buyer-api', () => ({
  fetchProcurementBuyer: (...args: unknown[]) => profileRead(...args),
  fetchProcurementBuyerRecords: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementBuyerDirectCategories: (...args: unknown[]) => directCategories(...args),
}))
// The contract awards (PROC-KB0Z step 1) are the browser's own read too: by default, never.
const awardsRead = vi.hoisted(() => vi.fn())
const totalsRead = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-contract-award-api')>()),
  fetchBuyerContractAwards: (...args: unknown[]) => awardsRead(...args),
  fetchBuyerContractAwardTotals: (...args: unknown[]) => totalsRead(...args),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))
// The reader as the browser knows it: signed in unless a case says otherwise (owner, 1 December 2026: later pages are a signed-in reader's).
const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'reader' }, signOut: async () => {} }
const ANONYMOUS: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))

const INITIAL: ProcurementBuyerInitialData = { choice: 2025, profile: buyerProfile(), records: buyerRecords() }

function page(search: ProcurementBuyerSearch = {}, initial: ProcurementBuyerInitialData = INITIAL, cui = '4364446') {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <TooltipProvider>
        <ProcurementBuyerPage cui={cui} search={search} initial={initial} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

/** The search a navigation wrote, from the updater the page passed. */
function lastSearch(previous: Record<string, unknown> = {}): Record<string, unknown> {
  const call = navigate.mock.calls[navigate.mock.calls.length - 1]?.[0] as { readonly search: (previous: Record<string, unknown>) => Record<string, unknown> }
  return call.search(previous)
}

describe('ProcurementBuyerPage', () => {
  beforeEach(() => {
    address.locale = 'ro'
    auth.value = SIGNED_IN
    navigate.mockReset()
    directCategories.mockReset()
    directCategories.mockImplementation(() => new Promise(() => undefined))
    profileRead.mockReset()
    profileRead.mockImplementation(() => new Promise(() => undefined))
    awardsRead.mockReset()
    awardsRead.mockImplementation(() => new Promise(() => undefined))
    totalsRead.mockReset()
    totalsRead.mockImplementation(() => new Promise(() => undefined))
  })

  /** Every link into the analysis on the page, as the address it writes. */
  const analyticsSearches = (root: ParentNode = document) =>
    [...root.querySelectorAll('a[href="/procurement/analytics"]')].map((link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>)

  /** An element's text as the eye reads it: without the links' hints for assistive technology. */
  const visibleText = (element: Element) => {
    const copy = element.cloneNode(true) as Element
    copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove())
    return copy.textContent ?? ''
  }

  /** The years chart's columns (named „2019, …"), not the firms-per-year bars (named „2019: …"). */
  const yearColumn = (year: number) => within(document.getElementById('ani')!).getByRole('button', { name: new RegExp(`^${year},`, 'u') })

  it('renders the profile without the direct purchases by category: the band waits for its own read, never says „none"', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('id="ce"')
    expect(html).not.toContain('Nicio achiziție directă în 2025.')
    expect(html).not.toContain('Alte lucrări de construcții')
    // The server never reads them: the API can take past the render's deadline.
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('shows a year before 2018 by its contract awards, its direct purchases said published from 2018, never „none" (owner, 1 December 2026)', () => {
    const profile = buyerProfile({
      period: yearPeriod(2017),
      firstYear: 2017,
      directPublished: false,
      direct: { count: null, valued: null, value: null, suppliers: null },
      directPrev: null,
      directMonths: [],
      directSuppliers: null,
      supplierCounties: [],
      supplierPlaces: false,
      countyShare: null,
      awardYears: [
        { year: 2017, value: null, count: 40 },
        { year: 2018, value: null, count: 9 },
      ],
    })
    render(page({}, { choice: 2017, profile, records: { direct: [] } }))
    const html = visibleText(document.body)
    expect(html).toContain('Achizițiile directe sunt publicate din 2018.')
    expect(html).not.toMatch(/Nicio achiziție directă în 2017/u)
    // No band of the largest direct purchases for a year that has none published.
    expect(document.getElementById('cele-mai-mari')).toBeNull()
    expect(html).not.toContain('Toate achizițiile directe din 2017')
    expect(html).toContain('a atribuit 12 contracte')
    // The years start at the page's first year: 2017's direct column hatched as unpublished, never drawn as none.
    expect(yearColumn(2017)).toHaveAttribute('aria-label', '2017, achiziții directe nepublicate, 40 de contracte')
    expect(yearColumn(2017)).toHaveAttribute('aria-pressed', 'true')
    expect(yearColumn(2018).getAttribute('aria-label')).not.toContain('nepublicate')
    expect(document.getElementById('ani')!.textContent).toContain('achiziții directe nepublicate (înainte de 2018)')
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('says a year before 2018 with no contract award as none of those, its direct purchases published from 2018', () => {
    const profile = buyerProfile({
      period: yearPeriod(2017),
      firstYear: 2017,
      directPublished: false,
      direct: { count: null, valued: null, value: null, suppliers: null },
      directPrev: null,
      awards: { count: 0, valued: 0, value: null, suppliers: null },
      frameworks: 0,
      directMonths: [],
    })
    const html = renderToStaticMarkup(page({}, { choice: 2017, profile, records: { direct: [] } }))
    expect(html).toContain('Niciun contract atribuit în 2017')
    expect(html).toContain('SEAP nu are contracte atribuite ale instituției în 2017. Achizițiile directe sunt publicate din 2018.')
    expect(html).not.toContain('Nicio achiziție în 2017')
  })

  it('shows the direct purchases by category once their read lands, for the profile’s own period', async () => {
    directCategories.mockResolvedValue(buyerDirectCategories())
    render(page())
    const what = document.getElementById('ce')!
    expect((await within(what).findAllByText('Alte lucrări de construcții')).length).toBeGreaterThan(0)
    expect(directCategories).toHaveBeenCalledWith('4364446', INITIAL.profile!.period, expect.anything())
  })

  it('says the direct purchases by category unavailable when their read fails, offers it again, and keeps the rest of the page', async () => {
    directCategories.mockRejectedValue(new Error('Internal server error @directCategories'))
    render(page())
    const what = document.getElementById('ce')!
    const alert = await within(what).findByRole('alert')
    expect(alert).toHaveTextContent('Cifrele nu s-au încărcat.')
    expect(within(what).queryByText('Nicio achiziție directă în 2025.')).toBeNull()
    expect(screen.getAllByText('Upper Level SRL').length).toBeGreaterThan(0)
    directCategories.mockResolvedValue(buyerDirectCategories())
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect((await within(what).findAllByText('Alte lucrări de construcții')).length).toBeGreaterThan(0)
    expect(directCategories).toHaveBeenCalledTimes(2)
  })

  it('says a failed refresh unavailable, never the rows, or the „none", it read before', async () => {
    const client = createTestQueryClient()
    const at = (search: ProcurementBuyerSearch) => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementBuyerPage cui="4364446" search={search} initial={INITIAL} />
        </TooltipProvider>
      </QueryClientProvider>
    )
    directCategories.mockResolvedValueOnce(buyerDirectCategories())
    const view = render(at({}))
    expect((await within(document.getElementById('ce')!).findAllByText('Alte lucrări de construcții')).length).toBeGreaterThan(0)
    // To contracts and back: the band reads again, and that read fails.
    view.rerender(at({ ce: 'contracte' }))
    directCategories.mockRejectedValueOnce(new Error('statement timeout'))
    view.rerender(at({}))
    expect(await within(document.getElementById('ce')!).findByRole('alert')).toHaveTextContent('Cifrele nu s-au încărcat.')
    expect(within(document.getElementById('ce')!).queryByText('Alte lucrări de construcții')).toBeNull()
    expect(directCategories).toHaveBeenCalledTimes(2)
  })

  it('says „no direct purchase" only when the profile counts none, and an empty list against a count unread', async () => {
    directCategories.mockResolvedValue([])
    const view = render(page())
    expect(await within(document.getElementById('ce')!).findByText('Categoriile achizițiilor nu s-au putut citi acum.')).toBeInTheDocument()
    expect(within(document.getElementById('ce')!).queryByText('Nicio achiziție directă în 2025.')).toBeNull()
    view.unmount()
    // No direct purchase counted, the contracts unread: the band stays on the direct purchases, and says none.
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    const unread = { count: null, valued: null, value: null, suppliers: null }
    render(page({}, { choice: 2025, profile: buyerProfile({ direct: none, awards: unread }) }))
    expect(await within(document.getElementById('ce')!).findByText('Nicio achiziție directă în 2025.')).toBeInTheDocument()
  })

  it('reads the categories for the profile shown: a late answer for another period never fills the band', async () => {
    const client = createTestQueryClient()
    const answers = new Map<number, (rows: ReturnType<typeof buyerDirectCategories>) => void>()
    directCategories.mockImplementation((_cui: string, period: { readonly year: number }) => new Promise((resolve) => answers.set(period.year, resolve)))
    const at = (initial: ProcurementBuyerInitialData) => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementBuyerPage cui="4364446" search={{ year: initial.choice as number }} initial={initial} />
        </TooltipProvider>
      </QueryClientProvider>
    )
    const view = render(at(INITIAL))
    await waitFor(() => expect(answers.has(2025)).toBe(true))
    view.rerender(at({ choice: 2024, profile: buyerProfile({ period: yearPeriod(2024) }) }))
    await waitFor(() => expect(answers.has(2024)).toBe(true))
    const [roads] = buyerDirectCategories()
    answers.get(2025)!(buyerDirectCategories())
    await new Promise((resolve) => setTimeout(resolve, 0))
    const what = document.getElementById('ce')!
    expect(within(what).queryByText('Alte lucrări de construcții')).toBeNull()
    answers.get(2024)!([{ ...roads!, value: 1_000, share: 1 }])
    expect((await within(what).findAllByText('Alte lucrări de construcții')).length).toBeGreaterThan(0)
    expect(directCategories).toHaveBeenLastCalledWith('4364446', yearPeriod(2024), expect.anything())
  })

  it('reads no direct purchases by category while the band shows contracts, ranked by their number', async () => {
    render(page({ ce: 'contracte' }))
    const what = document.getElementById('ce')!
    expect(within(what).getAllByText('Alte lucrări de construcții').length).toBeGreaterThan(0)
    // Contract categories by number (owner): their money is provisional.
    expect(within(what).getByText('2 contracte')).toBeInTheDocument()
    expect(what.textContent).not.toContain('9,6')
    await waitFor(() => expect(screen.getAllByText('Upper Level SRL').length).toBeGreaterThan(0))
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('lists the largest direct purchases only, with no toggle: the largest contracts are the contracts’ list by value (owner)', () => {
    render(page({ mari: undefined }))
    const band = document.getElementById('cele-mai-mari')!
    expect(within(band).getByText('Lucrări de amenajare parc')).toBeInTheDocument()
    expect(within(band).queryByRole('radiogroup')).toBeNull()
    expect(within(band).getByRole('heading', { level: 2 })).toHaveTextContent('Cele mai mari achiziții directe din 2025')
  })

  it('says the contract figures not computed yet, never „none" or „only directly", while the API does not count them (PROC-KB0Z step 1)', () => {
    const unread = { count: null, valued: null, value: null, suppliers: null }
    const profile = buyerProfile({ awards: unread, frameworks: null, procedures: [], proceduresUnlisted: 0, awardSuppliers: { rankedBy: 'count', rows: [] }, partial: true })
    const html = renderToStaticMarkup(page({}, { ...INITIAL, profile, records: buyerRecords() }))
    expect(html).not.toContain('Niciun contract atribuit')
    expect(html).not.toContain('doar direct')
    expect(html).toContain('contractele atribuite nu s-au putut citi acum')
    // Not computed yet, pointing to the contracts listed in their own band: never a failed read.
    expect(html).toContain('Cifrele contractelor nu sunt calculate încă; contractele atribuite sunt listate mai jos.')
    expect(html).not.toContain('Cifrele nu s-au încărcat.')
    // The direct purchases stay.
    expect(html).toContain('Lucrări de amenajare parc')
  })

  it('server-renders the institution, its period and its firms from the loader’s read', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('Orașul Otopeni')
    expect(html).toContain('Oraș din județul Ilfov, cu 22.660 de locuitori.')
    expect(html).toContain('Upper Level SRL')
    expect(html).toContain('Costalex Construct SRL')
    expect(html).toContain('Construct &amp; Acting SRL')
    expect(html).toContain('href="/entities/4364446"')
    expect(html).toContain('2026: an incomplet, până în mai 2026')
    // How that month is chosen, once on the page.
    expect(html).toContain('Datele merg până în mai 2026. Ne oprim la ultima lună încheiată care are cel puțin jumătate din înregistrările unei luni obișnuite. Decembrie intră abia când avem tot anul. Se mai pot adăuga înregistrări.')
    expect(html.split('Ne oprim la ultima lună')).toHaveLength(2)
    // The bands' titles carry the page's own ids.
    expect(html).toContain('id="institution-ani-title"')
    expect(html).not.toContain('id="supplier-')
  })

  it('says the contracts and the framework agreements together, as the contracts’ list counts them (the 89 and 90 of Sectorul 5)', async () => {
    const listOf = (recordCount: number) => mapBuyerContractAwards(rawAwards({ summary: { recordCount, valuedCount: 6, identityReviewCount: 0, undatedCount: 0 } }))
    const headCounts = () => {
      const text = visibleText(screen.getByRole('heading', { level: 1 }).nextElementSibling!)
      const awarded = Number(/a atribuit (\d+) contracte/u.exec(text)?.[1] ?? NaN)
      const signed = /a semnat (\d+) acord/u.exec(text)
      return { awarded, signed: signed ? Number(signed[1]) : null }
    }
    const listCount = async () => Number(/^(\d+) contracte atribuite/u.exec((await within(document.getElementById('contracte')!).findByText(/contracte atribuite în 2025/u)).textContent ?? '')?.[1] ?? NaN)

    // Framework agreements counted: the head says both, the list says it holds both, and the two add up to the list.
    awardsRead.mockResolvedValue(listOf(13))
    render(page())
    expect(headCounts()).toEqual({ awarded: 12, signed: 1 })
    expect(await listCount()).toBe(13)
    expect(within(document.getElementById('contracte')!).getByText(/acordurile-cadru incluse/u)).toBeInTheDocument()
    expect(document.body.textContent).toContain('plus 1 acord-cadru')
    cleanup()

    // None: the two counts are the same number, and neither speaks of framework agreements.
    awardsRead.mockResolvedValue(listOf(12))
    render(page({}, { ...INITIAL, profile: buyerProfile({ frameworks: 0 }) }))
    expect(headCounts()).toEqual({ awarded: 12, signed: null })
    expect(await listCount()).toBe(12)
    expect(document.getElementById('contracte')!.textContent).not.toContain('acordurile-cadru incluse')
    expect(document.getElementById('contracte')!.textContent).not.toContain('lista e o citire separată')
    cleanup()

    // Their count unread: each says what it counts — the figure without them, the list with them.
    awardsRead.mockResolvedValue(listOf(13))
    render(page({}, { ...INITIAL, profile: buyerProfile({ frameworks: null }) }))
    expect(headCounts()).toEqual({ awarded: 12, signed: null })
    expect(document.body.textContent).toContain('fără acordurile-cadru')
    expect(await listCount()).toBe(13)
    expect(within(document.getElementById('contracte')!).getByText(/acordurile-cadru incluse/u)).toBeInTheDocument()
    cleanup()

    // The list parts from the head (15 against 12 and 1): the head's figures are said beside the list's, each by what it counts.
    awardsRead.mockResolvedValue(listOf(15))
    render(page())
    expect(headCounts()).toEqual({ awarded: 12, signed: 1 })
    expect(await listCount()).toBe(15)
    expect(document.getElementById('contracte')!.textContent).toContain('Sus, analiza numără 12 contracte și 1 acord-cadru în aceeași perioadă; lista e o citire separată.')
    cleanup()
    awardsRead.mockResolvedValue(listOf(13))
    render(page({}, { ...INITIAL, profile: buyerProfile({ frameworks: 0 }) }))
    expect(await listCount()).toBe(13)
    expect(document.getElementById('contracte')!.textContent).toContain('Sus, analiza numără 12 contracte în aceeași perioadă; lista e o citire separată.')
  })

  it('says beside the figures of 2018 why its number of purchases is high, and nothing for another year (owner, 25 December 2026)', () => {
    const facts = (year: number) => renderToStaticMarkup(page({}, { choice: year, profile: buyerProfile({ period: yearPeriod(year) }) }))
    // Under the figures, and in „Cum cumpără" beside the number and its average.
    expect(facts(2018).match(/portalul vechi SEAP înregistra fiecare produs ca achiziție separată/gu)).toHaveLength(2)
    expect(facts(2019)).not.toContain('portalul vechi SEAP')
  })

  it('says under a name taken from SEAP that it is, and under no other (owner, 25 December 2026)', () => {
    const { identity } = buyerProfile()
    const head = (nameFromSeap?: true) => renderToStaticMarkup(page({}, { choice: 2025, profile: buyerProfile({ identity: { ...identity, ...(nameFromSeap ? { nameFromSeap } : {}) } }) }))
    expect(head(true)).toContain('Nume preluat din SEAP')
    expect(head()).not.toContain('Nume preluat din SEAP')
  })

  it('says how many contracts the contract money covers, and compares 2018 with no year before it', () => {
    const html = renderToStaticMarkup(page())
    // 5 of the 12 awards carry a value: the sum is theirs.
    expect(html).toContain('15,1 mil. lei la 5 contracte, provizoriu')
    expect(html).toContain('+44% față de 2024')
    const first = renderToStaticMarkup(page({}, { choice: 2018, profile: buyerProfile({ period: yearPeriod(2018), directPrev: null }) }))
    expect(first).not.toContain('față de 2017')
  })

  it('orders the bands as the owner approved, unnumbered, the institution last, and no firms’ county anywhere', () => {
    render(page())
    const nav = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(nav).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#ani', '#de-la-cine', '#cum', '#ce', '#contracte', '#cele-mai-mari', '#despre'])
    // No supplier county (owner, 18 November and 1 December 2026): no band, no figure's note, no address.
    expect(document.getElementById('de-unde')).toBeNull()
    expect(document.body.textContent).not.toContain('la firme din')
    expect(analyticsSearches().some((search) => 'judet_firma' in search || 'loc_firma' in search)).toBe(false)
  })

  it('writes a band’s choice to the URL, and leaves its default out', () => {
    render(page())
    fireEvent.click(within(document.getElementById('ce')!).getByRole('radio', { name: 'Contracte' }))
    expect(lastSearch({ year: 2023 })).toEqual({ year: 2023, ce: 'contracte' })
    fireEvent.click(within(document.getElementById('ani')!).getByRole('radio', { name: 'Pe luni' }))
    expect(lastSearch()).toEqual({ timp: 'luni' })
  })

  it('makes a year from the chart the page’s, the year in progress included, and writes it out', () => {
    render(page())
    fireEvent.click(yearColumn(2019))
    expect(lastSearch()).toEqual({ year: 2019 })
    fireEvent.click(yearColumn(2026))
    expect(lastSearch({ year: 2019 })).toEqual({ year: 2026 })
    fireEvent.click(yearColumn(2025))
    expect(lastSearch({ year: 2026 })).toEqual({ year: 2025 })
  })

  it('draws the page’s year on the chart even with no record in it', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    render(page({ year: 2026 }, { choice: 2026, profile: buyerProfile({ period: yearPeriod(2026, '2026-05'), partYear: null, directYears: buyerProfile().directYears.filter((point) => point.year < 2026), direct: none, awards: none }) }))
    expect(yearColumn(2026)).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows every month since 2018 in the grid, the months after SEAP’s cutoff left open, with one tab stop on its largest month', () => {
    render(page({ timp: 'luni' }, { choice: 2026, profile: buyerProfile({ period: yearPeriod(2026, '2026-05'), directPrev: null }) }))
    const grid = within(document.getElementById('ani')!).getByRole('table', { name: /pe ani și luni/u })
    const months = within(grid).getAllByRole('button')
    // 2018 through 2026: nine rows of twelve.
    expect(months).toHaveLength(108)
    expect(months.filter((month) => month.tabIndex === 0).map((month) => month.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^mai 202[45]: /u)])
    expect(months.filter((month) => /^(iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie) 2026: date incomplete$/u.test(month.getAttribute('aria-label') ?? ''))).toHaveLength(7)
    // A month with no purchase is said as none, never as unknown.
    expect(months.find((month) => month.getAttribute('aria-label')?.startsWith('ianuarie 2019'))).toHaveAttribute('aria-label', 'ianuarie 2019: nicio achiziție directă cu valoare')
    // A row's year opens its months in the analysis, through the cutoff in the year in progress.
    const rows = analyticsSearches(grid)
    expect(rows).toContainEqual({ cumparator: 4364446, perioada: '2026-01..2026-05', dupa: 'luna' })
    expect(rows).toContainEqual({ cumparator: 4364446, perioada: 2025, dupa: 'luna' })
    // Months of the year over a whole year's residents: said as such.
    expect(document.body.textContent).toContain('achiziții directe, până în mai 2026')
  })

  it('says a mark’s figures in a tooltip: on keyboard focus, on hover and on a tap, which a tap elsewhere dismisses', async () => {
    render(page())
    const tip = () => screen.queryByRole('tooltip')?.textContent ?? null
    const year = yearColumn(2025)
    act(() => year.focus())
    expect(tip()).toMatch(/^2025/u)
    expect(tip()).toContain('a cumpărat direct de la 72 de furnizori')
    fireEvent.click(year)
    expect(lastSearch()).toEqual({ year: 2025 })
    act(() => year.blur())
    expect(tip()).toBeNull()
    // The firms per year, on a pointer.
    const firms = within(document.getElementById('de-la-cine')!).getByRole('button', { name: '2024: 60 de furnizori' })
    fireEvent.pointerMove(firms, { pointerType: 'mouse' })
    expect(tip()).toBe('60 de furnizori2024')
    fireEvent.pointerLeave(firms, { pointerType: 'mouse' })
    expect(tip()).toBeNull()
    // A finger: the strip's first supplier, then a tap elsewhere.
    const tap = (element: Element) => {
      fireEvent.pointerDown(element, { pointerType: 'touch' })
      fireEvent.pointerUp(element, { pointerType: 'touch' })
      fireEvent.click(element)
    }
    const part = within(document.getElementById('de-la-cine')!).getByRole('button', { name: 'Upper Level SRL: 13%' })
    tap(part)
    expect(tip()).toBe('13%Upper Level SRL')
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    tap(screen.getByRole('heading', { level: 1 }))
    expect(tip()).toBeNull()
  })

  it('says how the money splits between the first suppliers, never counting a reserved group as one', () => {
    render(page())
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain('Primul furnizor are 13% din valoarea achizițiilor directe cu furnizor cunoscut din 2025, primii cinci 44%. A cumpărat direct de la 72 de furnizori.')
    cleanup()
    // The natural persons' group first: no „first supplier", in the sentence or in the figures; the group unnamed and unlinked.
    const base = buyerProfile()
    const group = { cui: 'natural_person', count: 50, value: 9_000_000, share: 0.25, displayKind: null, displayName: null }
    const hospital = buyerProfile({
      identity: { ...base.identity, entityType: 'health', isTownHall: false, population: null },
      directSuppliers: { rankedBy: 'value', rows: [group, ...base.directSuppliers!.rows] },
      countyShare: null,
    })
    render(page({}, { choice: 2025, profile: hospital }))
    const grouped = document.getElementById('de-la-cine')!
    expect(grouped.textContent).not.toMatch(/Primul furnizor|primii/u)
    expect(grouped.textContent).toContain('A cumpărat direct de la 72 de furnizori.')
    expect(screen.queryByText('La primul furnizor')).toBeNull()
    const row = [...grouped.querySelectorAll('li')].find((item) => item.textContent?.startsWith('Persoane fizice'))!
    expect(row.querySelector('a')).toBeNull()
    expect(analyticsSearches().some((search) => String(search.furnizor ?? '').includes('natural'))).toBe(false)
  })

  it('weighs a town hall per inhabitant, and anyone else by its first supplier’s share', () => {
    render(page())
    expect(screen.getByText('Pe locuitor')).toBeInTheDocument()
    expect(screen.queryByText('La primul furnizor')).toBeNull()
    cleanup()
    const base = buyerProfile()
    render(page({}, { choice: 2025, profile: buyerProfile({ identity: { ...base.identity, entityType: 'health', isTownHall: false, population: null } }) }))
    const figure = screen.getByText('La primul furnizor').closest('div')!
    expect(figure.textContent).toContain('Upper Level SRL')
    expect(screen.queryByText('Pe locuitor')).toBeNull()
  })

  it('links every figure of the head’s sentence and every supplier into the analysis, on the institution and the period', () => {
    render(page())
    const sentence = screen.getByRole('heading', { level: 1 }).nextElementSibling!
    expect(analyticsSearches(sentence)).toEqual([
      { cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
      { cumparator: 4364446, perioada: 2025 },
      { tip: 'contracte', cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
    ])
    // A company the API names: its page on the same period, and what the institution bought from it.
    const who = document.getElementById('de-la-cine')!
    const upper = within(who).getAllByRole('link', { name: 'Upper Level SRL' })[0]!
    expect(upper).toHaveAttribute('href', '/procurement/suppliers/30153499')
    expect(JSON.parse(upper.getAttribute('data-search') ?? '{}')).toEqual({ year: 2025 })
    expect(analyticsSearches(who)).toContainEqual({ cumparator: 4364446, furnizor: 30153499, perioada: 2025, dupa: 'inregistrari' })
    expect(analyticsSearches(who)).toContainEqual({ tip: 'contracte', cumparator: 4364446, furnizor: 16634489, perioada: 2025, dupa: 'inregistrari' })
    // Every year's lists: the direct purchases from 2018 through SEAP's cutoff, the contracts from the page's first year.
    const head = screen.getByRole('heading', { level: 1 }).closest('section')!
    expect(analyticsSearches(head)).toContainEqual({ tip: 'contracte', cumparator: 4364446, perioada: '2018-01..2026-12', dupa: 'inregistrari' })
  })

  describe('in the page’s language', () => {
    /** The searches written by the links to one kind of page, once each. */
    const searchesOf = (root: ParentNode, selector: string) => [...new Set([...root.querySelectorAll(selector)].map((link) => link.getAttribute('data-search')))]
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }

    it('keeps an English reader in English on the suppliers and the budget, with the page’s year and nothing else', async () => {
      address.locale = 'en'
      awardsRead.mockResolvedValue(
        mapBuyerContractAwards(
          rawAwards({
            rows: [
              rawRow(),
              rawRow({ recordId: 'e_licitatie:ca:100235:550012', winners: [{ order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: false }] }),
            ],
          }),
        ),
      )
      render(page({ ce: 'contracte', timp: 'luni' }))
      expect(searchesOf(document, 'a[href^="/entities/"]')).toEqual(['{"lang":"en"}'])
      // The largest direct purchases: the language alone.
      expect(searchesOf(document, '#cele-mai-mari a[href^="/procurement/direct-acquisitions/"]')).toEqual(['{"lang":"en"}'])
      const who = document.getElementById('de-la-cine')!
      expect(searchesOf(who, 'ol a[href^="/procurement/suppliers/"]')).toEqual(['{"year":2025,"lang":"en"}'])
      expect(searchesOf(who, 'table a[href^="/procurement/suppliers/"]')).toEqual(['{"lang":"en"}'])
      // A reserved group stays plain text.
      expect([...who.querySelectorAll('li')].find((item) => item.textContent?.includes('Furnizori nenumiți'))!.querySelector('a')).toBeNull()
      const awarded = document.getElementById('contracte')!
      await waitFor(() => expect(searchesOf(awarded, 'a[href="/procurement/suppliers/14837428"]')).toEqual(['{"year":2025,"lang":"en"}']))
      // The winner's list is no confirmed translation: its link stays as it was.
      expect(searchesOf(awarded, 'a[href="/procurement/contract-awards/winners/14837428"]')).toEqual(['{"year":2025}'])
    })

    it('keeps it on the ways out of a year, and of a code, with no purchase', () => {
      address.locale = 'en'
      render(page({}, { choice: 2025, profile: buyerProfile({ direct: none, awards: none, frameworks: 0, procedures: [] }) }))
      expect(screen.getByRole('link', { name: 'Vezi 2026' })).toHaveAttribute('data-search', '{"year":2026,"lang":"en"}')
      cleanup()
      const identity = { ...buyerProfile().identity, entityType: null }
      render(page({}, { choice: 2025, profile: buyerProfile({ direct: none, awards: none, frameworks: 0, procedures: [], directYears: [], awardYears: [], identity }) }))
      expect(screen.getByRole('link', { name: 'Vezi-l ca furnizor' })).toHaveAttribute('data-search', '{"lang":"en"}')
    })

    it('writes no language on a Romanian page', () => {
      render(page())
      expect(searchesOf(document, 'a[href^="/entities/"]')).toEqual(['{}'])
      expect(searchesOf(document, '#cele-mai-mari a[href^="/procurement/direct-acquisitions/"]')).toEqual(['{}'])
      const who = document.getElementById('de-la-cine')!
      expect(searchesOf(who, 'ol a[href^="/procurement/suppliers/"]')).toEqual(['{"year":2025}'])
      expect(searchesOf(who, 'table a[href^="/procurement/suppliers/"]')).toEqual(['{}'])
    })
  })

  it('never names, prints or links a person’s 13-digit code: through the profile’s own mapping of the API’s answers', async () => {
    // The real mapping (the API module is mocked here for its reads only), fed the API's raw answers.
    const api = await vi.importActual<typeof import('../../api/procurement-buyer-api')>('../../api/procurement-buyer-api')
    const { periodOf } = await import('../../lib/profile-period')
    // A code that cannot be a person's (month 99), standing in for one: the page must not care which it is.
    const person = '1809901221140'
    const period = periodOf(2025, 2025, { direct: '2026-05', contract: '2026-05' })
    const raw: Record<string, unknown> = {}
    for (const field of api.buyerProfileFields('4364446', period, 2025)) {
      raw[field.alias] =
        field.kind === 'stats'
          ? { blocks: [{ recordCount: '12', withValueCount: '12', valueAwardedSum: '1000000' }] }
          : field.kind === 'series'
            ? [{ points: [{ bucket: '2025', value: '1000000' }] }]
            : field.kind === 'concentration'
              ? [{ supplierCount: 9, top1Share: '0.4', top5Share: '0.9' }]
              : [{ rankedBy: 'value', buckets: [] }]
    }
    const bucket = (key: string, displayKind: string | null, displayName: string | null, share: string) => ({ key, kind: 'top', displayKind, displayName, recordCount: '3', valueSum: '120000', shareOfScope: share })
    raw.directSuppliers = [{ rankedBy: 'value', buckets: [bucket('30153499', 'company', 'Upper Level SRL', '0.4'), bucket(person, 'code_only', null, '0.2'), bucket('30111222', 'person_masked', 'Ion P*** PFA', '0.1')] }]
    raw.awardSuppliers = [{ rankedBy: 'count', buckets: [bucket(person, 'company', 'ION POPESCU', '0.5'), bucket('16634489', 'company', 'Construct & Acting SRL', '0.5')] }]
    raw.spanSuppliers = [
      { rankedBy: 'value', buckets: [bucket(person, 'company', 'ION POPESCU', '0.5'), bucket('9813902', 'company', 'Costalex Construct SRL', '0.3'), bucket('17046193', 'company', 'East Point Energy SRL', '0.2')] },
    ]
    const keys = api.buyerKeysOf(raw)
    const years = [{ points: [{ bucket: '2024', value: '100' }, { bucket: '2025', value: '100' }] }]
    // As the follow-up answers: one series for each code it sent, in order.
    const extras = api.mapBuyerExtras(Object.fromEntries([...keys.spanSuppliers.map((_, index) => [`s${index}`, years]), ['labels', []]]), ['4364446'], keys.spanSuppliers, 2025)
    const profile = {
      ...api.mapBuyerProfile(raw, '4364446', period, 2025, { direct: '2026-05', contract: '2026-05' }),
      names: extras.names,
      supplierYears: extras.supplierYears,
      firmsByYear: null,
      countyShare: null,
      partial: false,
      namesUnread: false,
    }
    // The server's seed: nothing of the person in what it serialises.
    const serialised = JSON.stringify(profile, (_key, value: unknown) => (value instanceof Map || value instanceof Set ? [...value] : value))
    expect(serialised).not.toContain(person)
    expect(serialised).not.toContain('ION POPESCU')
    render(page({}, { choice: 2025, profile, records: buyerRecords() }))
    // The years matrix is drawn, its two firms linked, the person's code in none of its rows.
    const matrix = within(document.getElementById('de-la-cine')!).getByRole('table')
    const matrixHrefs = within(matrix)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href') ?? '')
    expect(matrixHrefs.filter((href) => href.startsWith('/procurement/suppliers/'))).toEqual(['/procurement/suppliers/9813902', '/procurement/suppliers/17046193'])
    expect(matrix.textContent).not.toContain('ION POPESCU')
    expect(document.body.textContent).not.toContain(person)
    expect(document.body.innerHTML).not.toContain(person)
    const hrefs = [...document.querySelectorAll('a')].map((link) => `${link.getAttribute('href') ?? ''} ${link.getAttribute('data-search') ?? ''}`)
    expect(hrefs.some((href) => href.includes(person) || href.includes('30111222'))).toBe(false)
    expect(analyticsSearches().every((search) => search.furnizor === undefined || /^\d{2,10}$/u.test(String(search.furnizor)))).toBe(true)
    // The company the API names keeps its row and its link; the unnamed one is said as such.
    expect(hrefs.some((href) => href.startsWith('/procurement/suppliers/30153499'))).toBe(true)
    expect(document.getElementById('de-la-cine')!.textContent).toContain('Furnizor nenumit')
  })

  it('says a year with no record once, instead of seven empty bands', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    render(page({}, { choice: 2025, profile: buyerProfile({ direct: none, awards: none, frameworks: 0, procedures: [] }) }))
    expect(screen.getByRole('heading', { name: 'Nicio achiziție în 2025' })).toBeInTheDocument()
    expect(document.getElementById('ce')).toBeNull()
    expect(document.getElementById('cele-mai-mari')).toBeNull()
    // The way out is the newest year with records — here the year in progress — as a link.
    const other = screen.getByRole('link', { name: 'Vezi 2026' })
    expect(other).toHaveAttribute('href', '/procurement/institutions/4364446')
    expect(JSON.parse(other.getAttribute('data-search') ?? '{}')).toEqual({ year: 2026 })
  })

  it('offers a code with no purchase its supplier page only when it is a company’s or an institution’s code', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    const nothing = buyerProfile({ direct: none, awards: none, frameworks: 0, procedures: [], directYears: [], awardYears: [], identity: { ...buyerProfile().identity, entityType: null } })
    render(page({}, { choice: 2025, profile: nothing }))
    expect(screen.getByRole('link', { name: 'Vezi-l ca furnizor' })).toHaveAttribute('href', '/procurement/suppliers/4364446')
    cleanup()
    const person = '1809901221140'
    render(page({}, { choice: 2025, profile: { ...nothing, identity: { ...nothing.identity, cui: person } } }, person))
    expect(screen.queryByRole('link', { name: 'Vezi-l ca furnizor' })).toBeNull()
  })

  it('shows CUIs and says why when the names could not be read', () => {
    render(page({}, { choice: 2025, profile: buyerProfile({ partial: true, namesUnread: true, names: new Map(), supplierYears: [] }) }))
    expect(screen.getByText(/firmele apar cu codul fiscal/)).toBeInTheDocument()
    // No supplier is named by the spine: a contract firm and a direct-purchase firm both keep their bucket's gated name (DA-009).
    const who = within(document.getElementById('de-la-cine')!)
    expect(who.getAllByText('Construct & Acting SRL').length).toBeGreaterThan(0)
    expect(who.getAllByText('Upper Level SRL').length).toBeGreaterThan(0)
  })

  it('names each row by its own source when one code is a contract firm, a period seller with no gated name and a years seller (DA-009)', () => {
    const base = buyerProfile()
    const years = base.supplierYears[0]!
    const profile = buyerProfile({
      names: new Map([['30153499', 'SPINE NAME SRL']]),
      daNames: new Map([['30153499', 'YEARS NAME SRL']]),
      directSuppliers: { rankedBy: 'value', rows: base.directSuppliers!.rows.map((row) => (row.cui === '30153499' ? { ...row, displayName: null } : row)) },
      awardSuppliers: { rankedBy: 'count', rows: [{ cui: '30153499', count: 2, value: 12_220_000, share: 0.167, displayKind: 'company', displayName: 'CONTRACT BUCKET SRL' }] },
      supplierYears: [{ ...years, cui: '30153499' }, ...base.supplierYears.slice(1)],
    })
    render(page({}, { choice: 2025, profile }))
    const lists = [...document.getElementById('de-la-cine')!.querySelectorAll('ol')]
    const text = (list: Element) => list.textContent ?? ''
    // The period's direct-purchase row: its own bucket carried no name, so its code — never the spine's, nor the years'.
    const direct = lists.find((list) => text(list).includes('Inndesign Mobilier SRL'))!
    expect(text(direct)).toContain('CUI 30153499 (denumire indisponibilă în registrul firmelor)')
    expect(text(direct)).not.toContain('SPINE NAME')
    expect(text(direct)).not.toContain('YEARS NAME')
    expect(lists.some((list) => text(list).includes('CONTRACT BUCKET SRL'))).toBe(true)
    expect(document.getElementById('de-la-cine')!.textContent).not.toContain('SPINE NAME')
    expect(screen.getAllByText(/YEARS NAME/iu).length).toBeGreaterThan(0)
  })

  it('says the firms past the listed ones together, and leaves the reserved groups unnumbered', () => {
    const base = buyerProfile()
    // Nine firms, then the two reserved groups: the list's limit counts firms, so the groups are never cut by it.
    const rows = [
      ...Array.from({ length: 9 }, (_, index) => ({ cui: String(1001 + index), count: 20 - index, value: null, share: 0.05, displayKind: 'company', displayName: `FIRMA ${index + 1} SRL` })),
      { cui: 'withheld', count: 4, value: null, share: 0.05, displayKind: 'withheld', displayName: null },
      { cui: 'joint', count: 2, value: null, share: 0.02, displayKind: 'joint', displayName: null },
    ]
    render(page({}, { choice: 2025, profile: buyerProfile({ awardSuppliers: { rankedBy: 'count', rows, rest: { count: 23, value: null } }, awards: { ...base.awards, count: 80 } }) }))
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain('Alte firme, împreună: 23 de contracte.')
    expect(who.textContent).toContain('FIRMA 8 SRL')
    expect(who.textContent).not.toContain('FIRMA 9 SRL')
    expect(who.textContent).toContain('Contracte în asociere, neatribuite unei firme')
    const withheld = [...who.querySelectorAll('li')].find((item) => item.textContent?.includes('Furnizori nenumiți'))!
    expect(withheld.querySelector('a')).toBeNull()
  })

  it('never says no awards when the awards are counted but their suppliers not ranked (the API abstaining)', () => {
    const base = buyerProfile()
    render(page({}, { choice: 2025, profile: buyerProfile({ awards: { ...base.awards, count: 12 }, awardSuppliers: { rankedBy: 'count', rows: [] } }) }))
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain('Firmele care au câștigat contractele atribuite nu sunt disponibile încă.')
    expect(who.textContent).not.toContain('Niciun contract atribuit')
  })

  it('shows the contract awards’ reserved groups as plain rows, never linked (owner, 28 November 2026)', () => {
    const base = buyerProfile()
    const profile = buyerProfile({
      awardSuppliers: {
        rankedBy: 'count',
        rows: [
          ...base.awardSuppliers.rows,
          { cui: 'joint', count: 1, value: 2_000_000, share: 0.05, displayKind: 'joint', displayName: null },
          { cui: '30111222', count: 1, value: 1_000_000, share: 0.03, displayKind: 'person_masked', displayName: 'Ion P*** PFA' },
        ],
      },
    })
    render(page({}, { choice: 2025, profile }))
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain('Furnizori nenumiți')
    expect(who.textContent).toContain('Contracte în asociere, neatribuite unei firme')
    expect(who.textContent).toContain('Ion P*** PFA (CUI 30111222)')
    const hrefs = [...who.querySelectorAll('a')].map((link) => link.getAttribute('href') ?? '')
    expect(hrefs.some((href) => /\/procurement\/suppliers\/(withheld|joint|30111222)/u.test(href))).toBe(false)
    expect(hrefs.some((href) => href.startsWith('/procurement/suppliers/16634489'))).toBe(true)
    expect(analyticsSearches(who).some((search) => ['withheld', 'joint', 30111222, '30111222'].includes(search.furnizor as string))).toBe(false)
  })

  it('links a year-by-year seller to its page only when it was served as a company (root, 24 November 2026; PROC-KR9T)', () => {
    const profile = buyerProfile({
      daNames: new Map([
        ['9813902', 'Costalex Construct SRL'],
        ['17046193', 'Ion P*** PFA (CUI 17046193)'],
      ]),
      daLinked: new Set(['9813902']),
    })
    render(page({}, { choice: 2025, profile }))
    const matrix = within(document.getElementById('de-la-cine')!).getByRole('table')
    const hrefs = within(matrix)
      .queryAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(hrefs.some((href) => href?.startsWith('/procurement/suppliers/9813902'))).toBe(true)
    expect(hrefs.some((href) => href?.includes('17046193'))).toBe(false)
    expect(within(matrix).getAllByText('Ion P*** PFA (CUI 17046193)').length).toBeGreaterThan(0)
  })

  it('says when the last twelve months could not be read, shows the last complete year, and holds the records back', () => {
    // The profile fell back (no cutoff); the records, read for the last twelve months, are not the year's.
    render(page({}, { choice: 'recent', profile: buyerProfile({ partial: true }), records: buyerRecords() }))
    expect(screen.getAllByRole('status').some((status) => status.textContent?.includes('Ultimele 12 luni nu s-au putut citi acum; pagina arată 2025.'))).toBe(true)
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('Ultimele 12 luni')
    expect(within(document.getElementById('cele-mai-mari')!).queryByText('Lucrări de amenajare parc')).toBeNull()
  })

  it('shows the last twelve months — the default — in their own words, against the twelve before, December’s weight in the years band', () => {
    const months = ['2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'].map((month) => ({
      month,
      value: month === '2025-12' ? 6_000_000 : 1_000_000,
      count: 20,
    }))
    const profile = buyerProfile({ period: recentPeriod('2026-05'), cutoff: { direct: '2026-05', contract: '2026-05' }, directMonths: months })
    render(page({}, { choice: 'recent', profile, records: buyerRecords() }))
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('Ultimele 12 luni')
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent).toMatch(/În ultimele 12 luni \(iunie 2025 – mai 2026\) a făcut 293 de achiziții directe/)
    expect(document.body.textContent).toContain('față de cele 12 luni dinainte')
    expect(document.getElementById('ani')?.textContent).toContain('Decembrie a adus')
    // No year pressed on the chart.
    expect(screen.queryAllByRole('button', { pressed: true }).filter((button) => /^\d{4},/u.test(button.getAttribute('aria-label') ?? ''))).toEqual([])
    expect(analyticsSearches().filter((search) => search.perioada === '2025-06..2026-05').length).toBeGreaterThan(1)
    const firm = screen.getAllByRole('link').find((link) => link.getAttribute('href')?.startsWith('/procurement/suppliers/'))!
    expect(JSON.parse(firm.getAttribute('data-search') ?? '{}')).toEqual({})
  })

  it('picks the period from the head’s list: the last twelve months first, then the years, the year in progress marked', async () => {
    render(page({ year: 2025 }))
    const select = screen.getByRole('combobox', { name: 'Perioada' })
    expect(select).toHaveTextContent('2025')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent?.slice(0, 4))).toEqual(['Ulti', '2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018'])
    expect(options[1]).toHaveTextContent('incomplet')
    fireEvent.click(screen.getByRole('option', { name: /^2019/ }))
    expect(lastSearch()).toEqual({ year: 2019 })
  })

  it('reads a partial seed again on mount, and a whole one not', async () => {
    profileRead.mockClear()
    const whole = render(page())
    await act(async () => {})
    expect(profileRead).not.toHaveBeenCalled()
    whole.unmount()
    render(page({}, { choice: 2025, profile: buyerProfile({ partial: true }), records: buyerRecords() }))
    await waitFor(() => expect(profileRead).toHaveBeenCalledTimes(1))
  })

  it('keeps the name the server read in the tab while the browser reads the figures', async () => {
    document.title = 'Comuna Surduc — Achiziții publice — Transparenta.eu'
    render(page({}, { choice: 2025, name: 'Comuna Surduc' }))
    await act(async () => {})
    expect(document.title).toContain('Comuna Surduc')
  })

  it('shows the way back, the year and the CUI while the profile is on its way', () => {
    render(page({}, { choice: 2023 }))
    expect(screen.getByRole('link', { name: /Achiziții publice/ })).toHaveAttribute('href', '/procurement')
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('2023')
    expect(screen.getByText('4364446')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Secțiunile paginii' })).toBeNull()
  })

  describe('„Contractele atribuite" (PROC-KB0Z step 1)', () => {
    const awards = (total = 3) =>
      mapBuyerContractAwards(
        rawAwards({
          rows: [
            rawRow(),
            rawRow({
              recordId: 'e_licitatie:ca:100235:550012',
              title: 'Servicii de deszăpezire',
              winners: [{ order: 1, displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: true }],
            }),
            rawRow({
              recordId: 'e_licitatie:ca:100236:550013',
              title: 'Furnituri de birou',
              status: 'identity_review',
              additive: false,
              winners: [
                { order: 1, displayKind: 'code_only', fiscalCode: '30111223', name: null, disclosed: false },
                { order: 2, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null },
              ],
              winnerCount: 2,
            }),
          ],
          records: { total, hasMore: total > 20 },
        }),
      )

    it('reads the period’s awards in the browser and links only a winner the API names as a company', async () => {
      awardsRead.mockResolvedValue(awards())
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Servicii de deszăpezire')).toBeInTheDocument()
      expect(awardsRead.mock.calls[0]?.[0]).toEqual({ cui: '4364446', from: '2025-01-01', to: '2025-12-31', sort: 'awardDayDesc', page: 1 })
      expect(band).toHaveTextContent('3 contracte atribuite în 2025, acordurile-cadru incluse, 2 cu valoare publicată; 1 în verificare, cu valoarea în afara totalurilor.')
      const hrefs = within(band)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
      expect(hrefs).toContain('/procurement/contract-awards/e_licitatie:ca:100234:550011')
      expect(hrefs).toContain('/procurement/suppliers/14837428')
      expect(hrefs.some((href) => href?.includes('30111222') || href?.includes('30111223'))).toBe(false)
      expect(band).toHaveTextContent('Ion P*** PFA (CUI 30111222)')
      expect(band).toHaveTextContent('CUI 30111223 (nume nepublicat), Câștigător nepublicat')
      expect(band).toHaveTextContent('în verificare')
    })

    it('links a registry-named winner outside the direct purchases’ gate to its contract awards', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows: [rawRow({ winners: [{ order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: false }] })] })))
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByRole('link', { name: 'CONSTRUCT TEST SRL' })).toHaveAttribute('href', '/procurement/contract-awards/winners/14837428')
      expect(within(band).queryAllByRole('link').some((link) => link.getAttribute('href')?.includes('/procurement/suppliers/'))).toBe(false)
    })

    it('shows the money per kind with the API’s labels, never added up, from its own read of the same window', async () => {
      awardsRead.mockResolvedValue(awards())
      totalsRead.mockResolvedValue(mapBuyerContractAwardTotals(rawTotals().totals[0]!))
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Modificări de preț')).toBeInTheDocument()
      expect(totalsRead.mock.calls[0]?.[0]).toEqual({ cui: '4364446', from: '2025-01-01', to: '2025-12-31' })
      const figures = [...band.querySelectorAll('dl > div')].map((entry) => entry.textContent?.replace(/\u00a0/gu, ' '))
      expect(figures).toEqual(['Valoare atribuită12,3 mil. lei', 'Modificări de preț−350.000 lei', 'Plafoane ale acordurilor-cadru45,0 mil. lei'])
      expect(band).toHaveTextContent('Cele trei valori nu se adună între ele: plafonul unui acord-cadru este o valoare maximă, nu o sumă atribuită.')
      expect(band).toHaveTextContent('Include contractele atribuite din 2025; 3 fără dată sunt lăsate deoparte.')
    })

    it('shows the window’s money on an empty first page too, and nothing beside „none" when the window has no record of any kind', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows: [], summary: { recordCount: 0, valuedCount: 0, identityReviewCount: 0, undatedCount: 0 }, records: { total: 0, hasMore: false } })))
      totalsRead.mockResolvedValue(mapBuyerContractAwardTotals(rawTotals().totals[0]!))
      render(page())
      const band = document.getElementById('contracte')!
      // The money build may count an award the records release has not caught up with: said, not hidden.
      expect(await within(band).findByText('Modificări de preț')).toBeInTheDocument()
      expect(band).toHaveTextContent('Niciun contract atribuit în 2025.')
      cleanup()
      const none = [
        { valueKind: 'awarded', sumLei: '0.00', recordCount: '0' },
        { valueKind: 'modification_change', sumLei: '0.00', recordCount: '0' },
        { valueKind: 'framework_ceiling', sumLei: '0.00', recordCount: '0' },
      ]
      totalsRead.mockResolvedValue(mapBuyerContractAwardTotals(rawTotals({ totals: none }).totals[0]!))
      render(page())
      const empty = document.getElementById('contracte')!
      expect(await within(empty).findByText('Niciun contract atribuit în 2025.')).toBeInTheDocument()
      await waitFor(() => expect(totalsRead).toHaveBeenCalledTimes(2))
      await waitFor(() => expect(empty.querySelector('.animate-pulse')).toBeNull())
      expect(empty.querySelector('dl')).toBeNull()
      expect(empty).not.toHaveTextContent('Sumele în lei nu sunt disponibile acum.')
    })

    it('keeps the counts and the list when the money is not served, and says only the money unavailable', async () => {
      awardsRead.mockResolvedValue(awards())
      totalsRead.mockRejectedValue(new CaTotalsOffError())
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Sumele în lei nu sunt disponibile acum.')).toBeInTheDocument()
      expect(band).toHaveTextContent('Servicii de deszăpezire')
      expect(band.querySelector('dl')).toBeNull()
    })

    it('says one award and one undated award in the singular', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ summary: { recordCount: 1, valuedCount: 1, identityReviewCount: 0, undatedCount: 1 } })))
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText(/^1 contract atribuit în 2025, acordurile-cadru incluse, 1 cu valoare publicată\. /u)).toBeInTheDocument()
      expect(band).toHaveTextContent('Încă un contract al instituției nu are dată de atribuire, așa că nu apare în nicio perioadă.')
    })

    it('offers the first page for a page past the list’s end, with no pager to contradict it', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ rows: [], records: { page: 500, total: 3, hasMore: false } })))
      render(page({ pagina: 500 }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Pagina aceasta nu are contracte.')).toBeInTheDocument()
      expect(within(band).queryByText(/Pagina 500/)).toBeNull()
      fireEvent.click(within(band).getByRole('button', { name: 'Înapoi la prima pagină' }))
      expect(lastSearch({ pagina: 500 })).toEqual({})
    })

    it('asks a year before the floor as it is, and says from the answer’s floor that it is not published yet, never „none"', async () => {
      awardsRead.mockResolvedValue(awards(0))
      render(page({}, { choice: 2020, profile: buyerProfile({ period: yearPeriod(2020), directPrev: null }) }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText(/Contractele atribuite înainte de .*2021 nu sunt încă publicate\./u)).toBeInTheDocument()
      expect(band).not.toHaveTextContent('Niciun contract atribuit')
      expect(awardsRead).toHaveBeenCalledWith(expect.objectContaining({ from: '2020-01-01', to: '2020-12-31' }), expect.anything())
      // No money for a period wholly before the floor.
      expect(totalsRead).not.toHaveBeenCalled()
    })

    it('reads the money over the list’s own days: from the list’s floor when the period starts before it', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ summary: { window: { floor: '2021-07-01', from: '2021-07-01', to: '2021-12-31' } } })))
      render(page({}, { choice: 2021, profile: buyerProfile({ period: yearPeriod(2021), directPrev: null }) }))
      await waitFor(() => expect(totalsRead).toHaveBeenCalled())
      expect(totalsRead).toHaveBeenCalledWith(expect.objectContaining({ from: '2021-07-01', to: '2021-12-31' }), expect.anything())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText(/Contractele atribuite înainte de .*2021 nu sunt încă publicate\./u)).toBeInTheDocument()
    })

    it('says the awards unavailable while the API serves none, never „none"', async () => {
      awardsRead.mockRejectedValue(new CaRecordsOffError())
      render(page())
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Contractele atribuite nu sunt disponibile acum.')).toBeInTheDocument()
      expect(band).not.toHaveTextContent('Niciun contract atribuit')
    })

    it('writes the order and the page to the URL, the defaults left out, and starts another order on its first page', async () => {
      awardsRead.mockResolvedValue(awards(45))
      render(page({ pagina: 1 }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Pagina 1 din 3')).toBeInTheDocument()
      fireEvent.click(within(band).getByRole('button', { name: /Înainte/ }))
      expect(lastSearch({ year: 2025 })).toEqual({ year: 2025, pagina: 2 })
      fireEvent.click(within(band).getByRole('radio', { name: 'Cele mai mari' }))
      expect(lastSearch({ pagina: 3 })).toEqual({ ordine: 'valoare' })
      fireEvent.click(within(band).getByRole('radio', { name: 'Cele mai noi' }))
      expect(lastSearch({ ordine: 'valoare', pagina: 2 })).toEqual({})
    })

    it('reads a reader not signed in the first page whatever page the address asks, the way to sign in where the next page was (owner, 1 December 2026)', async () => {
      auth.value = ANONYMOUS
      awardsRead.mockResolvedValue(awards(45))
      render(page({ pagina: 2 }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Pagina 1 din 3')).toBeInTheDocument()
      expect(awardsRead.mock.calls.map(([request]) => (request as { readonly page: number }).page)).toEqual([1])
      expect(within(band).getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument()
      expect(within(band).queryByRole('button', { name: /Înainte/ })).toBeNull()
      expect(within(band).queryByRole('button', { name: /Înapoi/ })).toBeNull()
      // The rows of the first page stay.
      expect(band).toHaveTextContent('Servicii de deszăpezire')
    })

    it('reads a signed-in reader the page the address asks', async () => {
      awardsRead.mockResolvedValue(mapBuyerContractAwards(rawAwards({ records: { page: 2, total: 45, hasMore: true } })))
      render(page({ pagina: 2 }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByText('Pagina 2 din 3')).toBeInTheDocument()
      expect(awardsRead.mock.calls[0]?.[0]).toMatchObject({ page: 2 })
      expect(within(band).queryByTestId('sign-in-to-see-more')).toBeNull()
    })

    it('offers a later page the API refused the sign-in again and the first page, never a retry', async () => {
      awardsRead.mockRejectedValue(new ApiAuthRequiredError())
      render(page({ pagina: 2 }))
      const band = document.getElementById('contracte')!
      expect(await within(band).findByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument()
      expect(awardsRead).toHaveBeenCalledTimes(1)
      expect(within(band).queryByRole('button', { name: /Încearcă din nou/ })).toBeNull()
      fireEvent.click(within(band).getByRole('button', { name: 'Înapoi la prima pagină' }))
      expect(lastSearch({ pagina: 2 })).toEqual({})
    })
  })
})
