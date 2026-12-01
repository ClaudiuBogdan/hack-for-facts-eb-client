import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
 * The buyer page's contract, as far as a unit test holds it: what the loader
 * read is in the HTML the server sends — the buyer named by its place, the
 * year in a sentence, the figures, the firms by name — in the owner's band
 * order, and each choice written to the URL with its default left out.
 */

const navigate = vi.fn()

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

  it('renders the profile without the direct purchases by category: the band waits for its own read, never says „none"', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('id="ce"')
    expect(html).not.toContain('Nicio achiziție directă în 2025.')
    expect(html).not.toContain('Alte lucrări de construcții')
    // The server never reads them: the API can take past the render's deadline.
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('shows a year before 2019 by its contract awards, its direct purchases said published from 2019, never „none" (owner, 1 December 2026)', () => {
    const profile = buyerProfile({
      period: yearPeriod(2018),
      firstYear: 2018,
      directPublished: false,
      direct: { count: null, valued: null, value: null, suppliers: null },
      directPrev: null,
      directMonths: [],
      directSuppliers: null,
      supplierCounties: [],
      supplierPlaces: false,
      countyShare: null,
      awardYears: [
        { year: 2018, value: null, count: 40 },
        { year: 2019, value: null, count: 9 },
      ],
    })
    const html = renderToStaticMarkup(page({}, { choice: 2018, profile, records: { contracts: null, direct: [] } }))
    expect(html).toContain('Achizițiile directe sunt publicate din 2019.')
    expect(html).not.toMatch(/Nicio achiziție directă în 2018/u)
    expect(html).not.toContain('Toate achizițiile directe din 2018')
    expect(html).toContain('a atribuit 12 contracte')
    // The chart starts at the page's first year, its 2018 column saying the direct purchases unpublished, never none.
    expect(html).toContain('Pe ani, din 2018')
    expect(html).toContain('2018: achizițiile directe sunt publicate din 2019, 40 de contracte')
    expect(html).toMatch(/2019: (?!achizițiile directe sunt publicate)/u)
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('says a year before 2019 with no contract award as none of those, its direct purchases published from 2019', () => {
    const profile = buyerProfile({
      period: yearPeriod(2018),
      firstYear: 2018,
      directPublished: false,
      direct: { count: null, valued: null, value: null, suppliers: null },
      directPrev: null,
      awards: { count: 0, valued: 0, value: null, suppliers: null },
      frameworks: 0,
      directMonths: [],
    })
    const html = renderToStaticMarkup(page({}, { choice: 2018, profile, records: { contracts: null, direct: [] } }))
    expect(html).toContain('Niciun contract atribuit în 2018')
    expect(html).toContain('SEAP nu are contracte atribuite ale instituției în 2018. Achizițiile directe sunt publicate din 2019.')
    expect(html).not.toContain('Nicio achiziție în 2018')
  })

  it('shows the direct purchases by category once their read lands, for the profile’s own period', async () => {
    directCategories.mockResolvedValue(buyerDirectCategories())
    render(page())
    const what = document.getElementById('ce')!
    expect(await within(what).findByText('Alte lucrări de construcții')).toBeInTheDocument()
    expect(within(what).getByText(/Categoria cu cei mai mulți bani ai achizițiilor directe din 2025/u)).toBeInTheDocument()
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
    expect(await within(what).findByText('Alte lucrări de construcții')).toBeInTheDocument()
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
    expect(await within(document.getElementById('ce')!).findByText('Alte lucrări de construcții')).toBeInTheDocument()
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
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    render(page({ ce: 'directe' }, { choice: 2025, profile: buyerProfile({ direct: none }) }))
    expect(await within(document.getElementById('ce')!).findByText('Nicio achiziție directă în 2025.')).toBeInTheDocument()
  })

  it('keeps reading the categories of the profile shown while another period’s profile loads', async () => {
    const client = createTestQueryClient()
    const answers = new Map<number, (rows: ReturnType<typeof buyerDirectCategories>) => void>()
    directCategories.mockImplementation((_cui: string, period: { readonly year: number }) => new Promise((resolve) => answers.set(period.year, resolve)))
    let profile2024: (profile: ReturnType<typeof buyerProfile>) => void = () => undefined
    profileRead.mockImplementation((_cui: string, choice: unknown) => (choice === 2024 ? new Promise((resolve) => (profile2024 = resolve)) : new Promise(() => undefined)))
    const at = (initial: ProcurementBuyerInitialData) => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementBuyerPage cui="4364446" search={{ year: initial.choice as number }} initial={initial} />
        </TooltipProvider>
      </QueryClientProvider>
    )
    const view = render(at(INITIAL))
    await waitFor(() => expect(answers.has(2025)).toBe(true))
    // Another year picked, its profile on its way: the page keeps 2025's, and its categories with it.
    view.rerender(at({ choice: 2024 }))
    await waitFor(() => expect(profileRead).toHaveBeenCalledWith('4364446', 2024, expect.anything()))
    expect(answers.has(2024)).toBe(false)
    answers.get(2025)!(buyerDirectCategories())
    const what = document.getElementById('ce')!
    expect(await within(what).findByText('Alte lucrări de construcții')).toBeInTheDocument()
    // 2024's profile lands: its categories are read, and 2025's rows go.
    profile2024(buyerProfile({ period: yearPeriod(2024) }))
    await waitFor(() => expect(answers.has(2024)).toBe(true))
    expect(within(document.getElementById('ce')!).queryByText('Alte lucrări de construcții')).toBeNull()
    const [roads] = buyerDirectCategories()
    answers.get(2024)!([{ ...roads!, value: 1_000, share: 1 }])
    expect(await within(document.getElementById('ce')!).findByText('Alte lucrări de construcții')).toBeInTheDocument()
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
    expect(await within(what).findByText('Alte lucrări de construcții')).toBeInTheDocument()
    expect(directCategories).toHaveBeenLastCalledWith('4364446', yearPeriod(2024), expect.anything())
  })

  it('reads no direct purchases by category while the band shows contracts', async () => {
    render(page({ ce: 'contracte' }))
    expect(within(document.getElementById('ce')!).getByText('Alte lucrări de construcții')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByText('Upper Level SRL').length).toBeGreaterThan(0))
    expect(directCategories).not.toHaveBeenCalled()
  })

  it('shows the largest direct purchases alone, without the toggle, while the API serves no contracts (legacy off)', () => {
    // Asked for the contracts: there are none to list, so the band shows the direct purchases and offers no choice.
    render(page({ mari: 'contracte' }, { ...INITIAL, records: buyerRecords({ contracts: null }) }))
    const band = document.getElementById('cele-mai-mari')!
    expect(within(band).getByText('Lucrări de amenajare parc')).toBeInTheDocument()
    expect(within(band).queryByRole('radiogroup')).toBeNull()
    expect(within(band).queryByText('Contracte')).toBeNull()
    expect(within(band).queryByText('Cifrele nu s-au încărcat.')).toBeNull()
    cleanup()
    // With contracts served, the same band offers both.
    render(page({ mari: 'contracte' }))
    expect(within(document.getElementById('cele-mai-mari')!).getByText('Contracte')).toBeInTheDocument()
  })

  it('says the contract figures not computed yet, never „none" or „only directly", while the API does not count them (PROC-KB0Z step 1)', () => {
    const unread = { count: null, valued: null, value: null, suppliers: null }
    const profile = buyerProfile({ awards: unread, frameworks: null, procedures: [], proceduresUnlisted: 0, awardSuppliers: { rankedBy: 'count', rows: [] }, partial: true })
    const html = renderToStaticMarkup(page({}, { ...INITIAL, profile, records: buyerRecords({ contracts: null }) }))
    expect(html).not.toContain('Niciun contract atribuit')
    expect(html).not.toContain('doar direct')
    expect(html).toContain('contractele atribuite nu s-au putut citi acum')
    // Not computed yet, pointing to the contracts listed in their own band: never a failed read.
    expect(html).toContain('Cifrele contractelor nu sunt calculate încă.')
    expect(html).toContain('href="#contracte"')
    expect(html).not.toContain('Cifrele nu s-au încărcat.')
    // The direct purchases stay.
    expect(html).toContain('Lucrări de amenajare parc')
  })

  it('server-renders the buyer, its year and its firms from the loader’s read', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('Orașul Otopeni')
    expect(html).toContain('Oraș din județul Ilfov, cu 22.660 de locuitori.')
    expect(html).toContain('Upper Level SRL')
    expect(html).toContain('Costalex Construct SRL')
    expect(html).toContain('Construct &amp; Acting SRL')
    expect(html).toContain('href="/entities/4364446"')
    expect(html).toContain('Datele merg până în mai 2026.')
  })

  it('says how many contracts the contract money covers, and compares 2019 with no year before it', () => {
    const html = renderToStaticMarkup(page())
    // 5 of the 12 awards carry a value: the sum is theirs.
    expect(html).toContain('15,1\u00a0mil.\u00a0lei la 5 contracte, provizoriu')
    expect(html).toContain('+44% față de 2024')
    const first = renderToStaticMarkup(page({}, { choice: 2019, profile: buyerProfile({ period: yearPeriod(2019), directPrev: null }) }))
    expect(first).not.toContain('față de 2018')
  })

  it('numbers the bands in the owner’s order, the context last', () => {
    render(page())
    const nav = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(nav).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '#ce',
      '#de-la-cine',
      '#de-unde',
      '#cand',
      '#cum',
      '#contracte',
      '#cele-mai-mari',
      '#context',
    ])
  })

  it('writes a band’s choice to the URL, and leaves its default out', () => {
    render(page())
    fireEvent.click(within(document.getElementById('ce')!).getByRole('radio', { name: 'Contracte' }))
    expect(lastSearch({ year: 2023 })).toEqual({ year: 2023, ce: 'contracte' })
    // „Cele mai mari" opens on contracts when the year has any; direct purchases are the choice.
    fireEvent.click(within(document.getElementById('cele-mai-mari')!).getByRole('radio', { name: 'Achiziții directe' }))
    expect(lastSearch()).toEqual({ mari: 'directe' })
  })

  it('makes a year from the chart the page’s, the year in progress included, and writes it out', () => {
    render(page())
    fireEvent.click(screen.getByRole('button', { name: /^2019:/ }))
    expect(lastSearch()).toEqual({ year: 2019 })
    fireEvent.click(screen.getByRole('button', { name: /^2026:/ }))
    expect(lastSearch({ year: 2019 })).toEqual({ year: 2026 })
    // The page's default moves with the data, so a year picked stays in the URL.
    fireEvent.click(screen.getByRole('button', { name: /^2025:/ }))
    expect(lastSearch({ year: 2026 })).toEqual({ year: 2025 })
  })

  it('draws the page’s year on the chart even with no record in it', () => {
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    render(page({ year: 2026 }, { choice: 2026, profile: buyerProfile({ period: yearPeriod(2026, '2026-05'), partYear: null, directYears: buyerProfile().directYears.filter((point) => point.year < 2026), direct: none, awards: none }) }))
    expect(screen.getByRole('button', { name: /^2026:/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says how recent the year in progress is, and marks the months not read yet', () => {
    const months = buyerProfile().directMonths.map((month, index) => ({ ...month, month: `2026-${month.month.slice(5)}`, value: index < 5 ? 500_000 : null }))
    render(page({ year: 2026 }, { choice: 2026, profile: buyerProfile({ period: yearPeriod(2026, '2026-05'), directPrev: null, directMonths: months }) }))
    expect(screen.getAllByText('Date actualizate până la 31 mai 2026')).not.toHaveLength(0)
    // June through December: not read yet, not months with no purchase.
    expect(within(document.getElementById('cand')!).getAllByRole('button', { name: /: încă fără date$/ })).toHaveLength(7)
    expect(document.body.textContent).not.toContain('față de 2025')
    // Months of the year over a whole year's residents: said as such.
    expect(document.body.textContent).toContain('achiziții directe, până în mai 2026')
    // The analytics page opens on the page's months, never the calendar year.
    const searches = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/procurement/analytics')
      .map((link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>)
    expect(searches.some((search) => search.perioada === 2026)).toBe(false)
    expect(searches.filter((search) => search.perioada === '2026-01..2026-05').length).toBeGreaterThan(1)
  })

  it('picks the period from the head’s list: the last twelve months first, then the years, the year in progress marked', async () => {
    render(page({ year: 2025 }))
    const select = screen.getByRole('combobox', { name: 'Perioada' })
    expect(select).toHaveTextContent('2025')
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent?.slice(0, 4))).toEqual(['Ulti', '2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019'])
    // Their months, from the read's cutoff; their figures only once the page shows them.
    expect(options[0]).toHaveTextContent('Ultimele 12 luni, mai 2025 – aprilie 2026')
    expect(options[1]).toHaveTextContent('în curs')
    expect(options[2]).toHaveTextContent(/mil\. lei · 12 contracte/)
    fireEvent.click(screen.getByRole('option', { name: /^2019/ }))
    expect(lastSearch()).toEqual({ year: 2019 })
    // The last twelve months are the default: they leave the URL.
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: /^Ultimele 12 luni/ }))
    expect(lastSearch({ year: 2019 })).toEqual({ year: undefined })
  })

  it('shows the last twelve months — the default — in their own words, against the twelve before', () => {
    const months = ['2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05'].map((month) => ({
      month,
      value: month === '2025-12' ? 6_000_000 : 1_000_000,
      count: 20,
    }))
    const profile = buyerProfile({ period: recentPeriod('2026-05'), cutoff: { direct: '2026-05', contract: '2026-05' }, directMonths: months })
    render(page({}, { choice: 'recent', profile, records: buyerRecords() }))
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('Ultimele 12 luni')
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling?.textContent).toMatch(/În ultimele 12 luni \(iunie 2025 – mai 2026\) a făcut 293 de achiziții directe/)
    expect(screen.getAllByText('Date actualizate până la 31 mai 2026')).not.toHaveLength(0)
    expect(document.body.textContent).toContain('față de cele 12 luni dinainte')
    // No year pressed on the chart: its line says the twelve months.
    expect(screen.queryAllByRole('button', { pressed: true }).filter((button) => /^\d{4}:/.test(button.getAttribute('aria-label') ?? ''))).toEqual([])
    expect(document.body.textContent).toContain('Ultimele 12 luni: 36,4')
    // The month strip runs across the two years, December still marked, each year named where it begins.
    const strip = within(document.getElementById('cand')!)
    expect(strip.getAllByRole('button').map((button) => button.getAttribute('aria-label')?.split(':')[0])).toHaveLength(12)
    expect(document.getElementById('cand')?.textContent).toContain('20252026')
    expect(document.getElementById('cand')?.textContent).toContain('Decembrie a adus')
    // The analytics page and the other pages open on the same months.
    const searches = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/procurement/analytics')
      .map((link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>)
    expect(searches.filter((search) => search.perioada === '2025-06..2026-05').length).toBeGreaterThan(1)
    const firm = screen.getAllByRole('link').find((link) => link.getAttribute('href')?.startsWith('/procurement/suppliers/'))!
    expect(JSON.parse(firm.getAttribute('data-search') ?? '{}')).toEqual({})
  })

  it('opens each county row on exactly the purchases it counts, by firm', () => {
    render(page())
    const county = within(document.getElementById('de-unde')!).getAllByRole('link')[0]!
    expect(county.getAttribute('href')).toBe('/procurement/analytics')
    expect(JSON.parse(county.getAttribute('data-search') ?? '{}')).toEqual({ cumparator: 4364446, judet_firma: 'IF', perioada: 2025 })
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
    // The contract row keeps its own bucket's name, never the spine's (owner, 28 November 2026); the years' seller keeps its own ranking's.
    expect(lists.some((list) => text(list).includes('CONTRACT BUCKET SRL'))).toBe(true)
    expect(document.getElementById('de-la-cine')!.textContent).not.toContain('SPINE NAME')
    expect(screen.getAllByText(/YEARS NAME/iu).length).toBeGreaterThan(0)
  })

  it('says the firms past the listed ones together, and leaves the reserved groups unnumbered', () => {
    const base = buyerProfile()
    const rows = [...Array.from({ length: 8 }, (_, index) => ({ cui: String(1001 + index), count: 10 - index, value: null, share: 0.05, displayKind: 'company', displayName: `FIRMA ${index + 1} SRL` })), { cui: 'withheld', count: 4, value: null, share: 0.05, displayKind: 'withheld', displayName: null }]
    render(page({}, { choice: 2025, profile: buyerProfile({ awardSuppliers: { rankedBy: 'count', rows, rest: { count: 23, value: null } }, awards: { ...base.awards, count: 80 } }) }))
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain('Alte firme, împreună: 23 de contracte.')
    const withheld = [...who.querySelectorAll('li')].find((item) => item.textContent?.includes('Furnizori nenumiți'))!
    expect(withheld.textContent).not.toMatch(/\b09\b/u)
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
    const matrix = screen.getByRole('table')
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
    expect(screen.getByRole('status')).toHaveTextContent('Ultimele 12 luni nu s-au putut citi acum; pagina arată 2025.')
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('Ultimele 12 luni')
    expect(within(document.getElementById('cele-mai-mari')!).queryAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/procurement/contracts/'))).toEqual([])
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
      expect(band).toHaveTextContent('3 contracte atribuite în 2025, 2 cu valoare publicată; 1 în verificare, cu valoarea în afara totalurilor.')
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
      expect(await within(band).findByText('1 contract atribuit în 2025, 1 cu valoare publicată.')).toBeInTheDocument()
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
