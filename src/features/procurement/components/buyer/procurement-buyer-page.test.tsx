import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import { buyerProfile, buyerRecords } from '../../lib/buyer.fixture'
import { ProcurementBuyerPage, type ProcurementBuyerInitialData } from './procurement-buyer-page'
import { recentPeriod, yearPeriod } from '../../lib/profile-period.fixture'
import { CaRecordsOffError, CaTotalsOffError } from '../../api/procurement-contract-award-api'
import type { ProfileCategories } from '../../lib/category-parties'
import { caRowOf, mapBuyerContractAwardTotals } from '../../lib/contract-award-model'
import { rawRow, rawTotals } from '../../lib/contract-award.fixture'
import type { ProfileAwards } from '../../api/procurement-profile-awards-api'
import type { NoticeRow } from '../../lib/notice-groups'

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

// The reader is near every band; what waits for that is in profile-bands.test.tsx.
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: () => undefined, inView: true }) }))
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

// The page's reads never land here: what it shows is what the loader seeded. The categories, the contracts and their money
// are the browser's own reads, after the profile: each test says how they end (by default, never).
const profileRead = vi.hoisted(() => vi.fn())
const categoriesRead = vi.hoisted(() => vi.fn())
const awardsRead = vi.hoisted(() => vi.fn())
const marksRead = vi.hoisted(() => vi.fn())
const totalsRead = vi.hoisted(() => vi.fn())
vi.mock('../../api/procurement-buyer-api', () => ({
  fetchProcurementBuyer: (...args: unknown[]) => profileRead(...args),
  fetchProcurementBuyerRecords: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('../../api/procurement-category-parties-api', () => ({ fetchCategoryParties: (...args: unknown[]) => categoriesRead(...args) }))
vi.mock('../../api/procurement-profile-awards-api', () => ({
  fetchProfileAwards: (...args: unknown[]) => awardsRead(...args),
  fetchProfileMarks: (...args: unknown[]) => marksRead(...args),
}))
vi.mock('../../api/procurement-contract-award-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/procurement-contract-award-api')>()),
  fetchBuyerContractAwardTotals: (...args: unknown[]) => totalsRead(...args),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const party = (key: string, name: string, value: number, code: string | null = key) => ({ key, name, code, value })
const CATEGORIES: ProfileCategories = {
  rows: [
    {
      division: '45',
      name: { ro: 'Lucrări de construcții', en: 'Construction work' },
      value: 1_000_000,
      count: 12,
      parties: [party('30153499', 'Upper Level SRL', 600_000), party('withheld', 'Furnizori nenumiți', 100_000, null)],
    },
    // Who sold is not known: the category stands whole.
    { division: '33', name: { ro: 'Produse farmaceutice', en: 'Pharmaceutical products' }, value: 400_000, count: 3, parties: null },
  ],
  other: { value: 350_000, count: 21 },
}
/** One award of the list, as the API's row maps, with its notice. */
function notice({ noticeNo = 'CAN1', ...raw }: Parameters<typeof rawRow>[0] & { readonly noticeNo?: string | null }): NoticeRow {
  return { ...caRowOf(rawRow(raw)), noticeNo, buyer: null }
}
const awards = (rows: readonly NoticeRow[]): ProfileAwards => ({ floor: '2018-01-01', winnersUnnamed: false, total: rows.length, rows })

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
    navigate.mockReset()
    for (const read of [profileRead, categoriesRead, awardsRead, marksRead, totalsRead]) read.mockReset().mockImplementation(() => new Promise(() => undefined))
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

  it('renders the profile without the reads of its own bands: each waits, and none says „none"', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('id="ce"')
    expect(html).toContain('id="contracte"')
    expect(html).not.toContain('Nicio achiziție directă în 2025.')
    expect(html).not.toContain('Niciun contract atribuit în 2025.')
    // The server makes neither: the categories can pass the render's deadline, the contracts carry winners' codes.
    expect(categoriesRead).not.toHaveBeenCalled()
    expect(awardsRead).not.toHaveBeenCalled()
  })

  it('says what a number of suppliers holds wherever one stands, the years’ chart included', () => {
    const note = 'Furnizorii fără nume sau cod afișat sunt numărați împreună, ca unul singur. Achizițiile fără furnizor în date nu intră în acest număr.'
    const base = buyerProfile()
    expect(renderToStaticMarkup(page())).toContain(note)
    const unread = { ...base.direct, suppliers: null }
    expect(renderToStaticMarkup(page({}, { ...INITIAL, profile: buyerProfile({ direct: unread, firmsByYear: [{ year: 2025, count: 56 }] }) }))).toContain(note)
    expect(renderToStaticMarkup(page({}, { ...INITIAL, profile: buyerProfile({ direct: unread, firmsByYear: null }) }))).not.toContain(note)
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
    // No band of direct purchases for a year that has none published, nor a way to one.
    for (const id of ['de-la-cine', 'ce', 'cele-mai-mari']) {
      expect(document.getElementById(id)).toBeNull()
      expect(document.querySelector(`a[href="#${id}"]`)).toBeNull()
    }
    expect(html).toContain('a atribuit 12 contracte')
    // The years start at the page's first year: 2017's direct column hatched as unpublished, never drawn as none.
    expect(yearColumn(2017)).toHaveAttribute('aria-label', '2017, achiziții directe nepublicate, 40 de contracte')
    expect(yearColumn(2017)).toHaveAttribute('aria-pressed', 'true')
    expect(yearColumn(2018).getAttribute('aria-label')).not.toContain('nepublicate')
    expect(document.getElementById('ani')!.textContent).toContain('achiziții directe nepublicate (înainte de 2018)')
    expect(categoriesRead).not.toHaveBeenCalled()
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

  it('cuts each category into its first firms, for the profile’s own period; a group and an unknown split are said as such', async () => {
    categoriesRead.mockResolvedValue(CATEGORIES)
    render(page())
    const what = document.getElementById('ce')!
    expect(await within(what).findByText('Lucrări de construcții')).toBeInTheDocument()
    expect(categoriesRead).toHaveBeenCalledWith('institution', '4364446', INITIAL.profile!.period, expect.anything())
    expect(within(what).getByRole('link', { name: 'Upper Level SRL' })).toHaveAttribute('href', '/procurement/suppliers/30153499')
    const [split, whole, rest] = [...what.querySelectorAll('li')]
    expect(split!.textContent).toContain('12 achiziții directe')
    expect(split!.textContent).toMatch(/Upper Level SRL60%.*Furnizori nenumiți10%.*ceilalți 30%/u)
    expect(within(split!).getAllByRole('link')).toHaveLength(1)
    expect(whole!.textContent).not.toContain('ceilalți')
    // What the categories past the listed ones hold, so the list adds up.
    expect(rest).toHaveTextContent(/^Celelalte categorii 21 de achiziții directe350\.000\slei$/u)
  })

  it('says the categories unavailable when their read fails, offers it again, and keeps the rest of the page', async () => {
    categoriesRead.mockRejectedValue(new Error('Internal server error @categories'))
    render(page())
    const what = document.getElementById('ce')!
    const alert = await within(what).findByRole('alert')
    expect(alert).toHaveTextContent('Cifrele nu s-au încărcat.')
    expect(screen.getAllByText('Upper Level SRL').length).toBeGreaterThan(0)
    categoriesRead.mockResolvedValue(CATEGORIES)
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(await within(what).findByText('Lucrări de construcții')).toBeInTheDocument()
    expect(categoriesRead).toHaveBeenCalledTimes(2)
  })

  it('says the categories unread, never „none", when purchases are counted and none is given', async () => {
    for (const nothing of [{ rows: [], other: null }, null]) {
      categoriesRead.mockResolvedValue(nothing)
      const view = render(page())
      expect(await within(document.getElementById('ce')!).findByText('Categoriile achizițiilor nu s-au putut citi acum.')).toBeInTheDocument()
      view.unmount()
    }
    // None counted, and firms in the years before: the band stays for them, and says none of this period.
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }
    render(page({}, { choice: 2025, profile: buyerProfile({ direct: none, directSuppliers: { rankedBy: 'value', rows: [] } }) }))
    expect(document.getElementById('ce')).toBeNull()
    expect(within(document.getElementById('de-la-cine')!).getByText('Nicio achiziție directă în 2025.')).toBeInTheDocument()
  })

  it('lists the largest direct purchases only, with no toggle: the largest contracts are the contracts’ list by value (owner)', () => {
    render(page({ mari: undefined }))
    const band = document.getElementById('cele-mai-mari')!
    expect(within(band).getByText('Lucrări de amenajare parc')).toBeInTheDocument()
    expect(within(band).queryByRole('radiogroup')).toBeNull()
    expect(within(band).getByRole('heading', { level: 2 })).toHaveTextContent('Cele mai mari achiziții directe')
  })

  it('says the contracts unread, never „none" or „only directly", while the API does not count them (PROC-KB0Z step 1)', () => {
    const unread = { count: null, valued: null, value: null, suppliers: null }
    const profile = buyerProfile({ awards: unread, frameworks: null, procedures: [], proceduresUnlisted: 0, awardSuppliers: { rankedBy: 'count', rows: [] }, partial: true })
    const html = renderToStaticMarkup(page({}, { ...INITIAL, profile, records: buyerRecords() }))
    expect(html).not.toContain('Niciun contract atribuit')
    expect(html).not.toContain('doar direct')
    expect(html).toContain('contractele atribuite nu s-au putut citi acum')
    // The contracts' own list is a read of its own, and the direct purchases stay.
    expect(html).toContain('Contractele și acordurile-cadru, pe anunțuri')
    expect(html).toContain('Lucrări de amenajare parc')
  })

  it('server-renders the institution, its period and its firms from the loader’s read', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('Orașul Otopeni')
    expect(html).toContain('Oraș din județul Ilfov, cu 22.660 de locuitori.')
    expect(html).toContain('Upper Level SRL')
    expect(html).toContain('Costalex Construct SRL')
    expect(html).toContain('href="/entities/4364446"')
    expect(html).toContain('2026: an incomplet, până în mai 2026')
    // How that month is chosen, once on the page.
    expect(html).toContain(
      'Datele merg până în mai 2026. Ne oprim la ultima lună încheiată care are cel puțin jumătate din înregistrările unei luni obișnuite. Decembrie intră abia când avem tot anul. Se mai pot adăuga înregistrări.',
    )
    expect(html.split('Ne oprim la ultima lună')).toHaveLength(2)
    // The bands' titles carry the page's own ids.
    expect(html).toContain('id="institution-ani-title"')
    expect(html).not.toContain('id="supplier-')
  })

  it('says beside the figures of 2018 why its number of purchases is high, and nothing for another year (owner, 25 December 2026)', () => {
    const facts = (year: number) => renderToStaticMarkup(page({}, { choice: year, profile: buyerProfile({ period: yearPeriod(year) }) }))
    // Once, under the figures.
    expect(facts(2018).match(/portalul vechi SEAP înregistra fiecare produs ca achiziție separată/gu)).toHaveLength(1)
    expect(facts(2019)).not.toContain('portalul vechi SEAP')
  })

  it('says under a name taken from SEAP that it is, and under no other (owner, 25 December 2026)', () => {
    const { identity } = buyerProfile()
    const head = (nameFromSeap?: true) =>
      renderToStaticMarkup(page({}, { choice: 2025, profile: buyerProfile({ identity: { ...identity, ...(nameFromSeap ? { nameFromSeap } : {}) } }) }))
    expect(head(true)).toContain('Nume preluat din SEAP')
    expect(head()).not.toContain('Nume preluat din SEAP')
  })

  it('orders the bands as the owner approved (29 December 2026), unnumbered, how to read them last, and no firms’ county anywhere', () => {
    render(page())
    const nav = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['#ani', '#de-la-cine', '#ce', '#contracte', '#cele-mai-mari', '#despre'])
    // No supplier county (owner, 18 November and 1 December 2026): no band, no figure's note, no address.
    expect(document.getElementById('de-unde')).toBeNull()
    expect(document.body.textContent).not.toContain('la firme din')
    expect(analyticsSearches().some((search) => 'judet_firma' in search || 'loc_firma' in search)).toBe(false)
  })

  it('writes a band’s choice to the URL, and leaves its default out', () => {
    render(page())
    fireEvent.click(within(document.getElementById('contracte')!).getByRole('radio', { name: 'Cele mai mari' }))
    expect(lastSearch({ year: 2023 })).toEqual({ year: 2023, ordine: 'valoare' })
    fireEvent.click(within(document.getElementById('contracte')!).getByRole('radio', { name: 'Cele mai noi' }))
    expect(lastSearch({ ordine: 'valoare' })).toEqual({})
    fireEvent.click(within(document.getElementById('ani')!).getByRole('radio', { name: 'Pe luni' }))
    expect(lastSearch()).toEqual({ timp: 'luni' })
  })

  it('leads each figure to the band that explains it', () => {
    render(page())
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(
      within(figures)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['#ani', '#contracte', '#de-la-cine', '#despre'])
    expect(figures.textContent).toContain('2025, plus 1 acord-cadru')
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
    render(
      page(
        { year: 2026 },
        {
          choice: 2026,
          profile: buyerProfile({
            period: yearPeriod(2026, '2026-05'),
            partYear: null,
            directYears: buyerProfile().directYears.filter((point) => point.year < 2026),
            direct: none,
            awards: none,
          }),
        },
      ),
    )
    expect(yearColumn(2026)).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows every month since 2018 in the grid, the months after SEAP’s cutoff left open, with one tab stop on its largest month', () => {
    render(page({ timp: 'luni' }, { choice: 2026, profile: buyerProfile({ period: yearPeriod(2026, '2026-05'), directPrev: null }) }))
    const grid = within(document.getElementById('ani')!).getByRole('table', { name: /pe ani și luni/u })
    const months = within(grid).getAllByRole('button')
    // 2018 through 2026: nine rows of twelve.
    expect(months).toHaveLength(108)
    expect(months.filter((month) => month.tabIndex === 0).map((month) => month.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^mai 202[45]: /u)])
    expect(
      months.filter((month) => /^(iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie) 2026: date incomplete$/u.test(month.getAttribute('aria-label') ?? '')),
    ).toHaveLength(7)
    // A month with no purchase is said as none, never as unknown.
    expect(months.find((month) => month.getAttribute('aria-label')?.startsWith('ianuarie 2019'))).toHaveAttribute('aria-label', 'ianuarie 2019: nicio achiziție directă cu valoare')
    // A row's year opens its months in the analysis, through the cutoff in the year in progress.
    const rows = analyticsSearches(grid)
    expect(rows).toContainEqual({ cumparator: 4364446, perioada: '2026-01..2026-05', dupa: 'luna' })
    expect(rows).toContainEqual({ cumparator: 4364446, perioada: 2025, dupa: 'luna' })
    // Months of the year over a whole year's residents: said as such.
    expect(document.body.textContent).toContain('Achiziții directe pe locuitorpână în mai 2026')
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
    // A finger: a firm's year, then a tap elsewhere.
    const tap = (element: Element) => {
      fireEvent.pointerDown(element, { pointerType: 'touch' })
      fireEvent.pointerUp(element, { pointerType: 'touch' })
      fireEvent.click(element)
    }
    tap(within(within(document.getElementById('de-la-cine')!).getByRole('table')).getAllByRole('button')[0]!)
    expect(tip()).not.toBeNull()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    tap(screen.getByRole('heading', { level: 1 }))
    expect(tip()).toBeNull()
  })

  it('ranks its suppliers by number, and says so, where no purchase carries a value', () => {
    const base = buyerProfile()
    const rows = base.directSuppliers!.rows.map((row) => ({ ...row, value: null }))
    render(page({}, { choice: 2025, profile: buyerProfile({ directSuppliers: { rankedBy: 'count', rows } }) }))
    const first = within(document.getElementById('de-la-cine')!)
      .getByRole('list', { name: /Primii furnizori/u })
      .querySelector('li')!
    expect(first.textContent).toContain(`${rows[0]!.count}`)
    expect(first.textContent).toMatch(/achiziții directe$/u)
    expect(first.textContent).not.toContain('—')
  })

  it('says how the money splits between the first suppliers, never counting a reserved group as one', () => {
    render(page())
    const who = document.getElementById('de-la-cine')!
    expect(who.textContent).toContain(
      'Primul furnizor are 13% din valoarea achizițiilor directe cu furnizor cunoscut din 2025, primii cinci 44%. A cumpărat direct de la 72 de furnizori.',
    )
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
    expect(screen.queryByText('Achiziții directe de la primul furnizor')).toBeNull()
    const row = [...grouped.querySelectorAll('li')].find((item) => item.textContent?.startsWith('Persoane fizice'))!
    expect(row.querySelector('a')).toBeNull()
    expect(analyticsSearches().some((search) => String(search.furnizor ?? '').includes('natural'))).toBe(false)
  })

  it('weighs a town hall per inhabitant, and anyone else by its first supplier’s share', () => {
    render(page())
    const figure = () => screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(figure()).toHaveTextContent('Achiziții directe pe locuitor')
    expect(figure()).not.toHaveTextContent('primul furnizor')
    cleanup()
    const base = buyerProfile()
    render(page({}, { choice: 2025, profile: buyerProfile({ identity: { ...base.identity, entityType: 'health', isTownHall: false, population: null } }) }))
    // Of the direct purchases, and it says so.
    expect(figure()).toHaveTextContent('Achiziții directe de la primul furnizorUpper Level SRL')
    expect(figure()).not.toHaveTextContent('pe locuitor')
  })

  it('links every figure of the head’s sentence and every supplier into the analysis, on the institution and the period', () => {
    render(page())
    const sentence = screen.getByRole('heading', { level: 1 }).nextElementSibling!
    expect(analyticsSearches(sentence)).toEqual([
      { cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
      { cumparator: 4364446, perioada: 2025 },
      { tip: 'contracte', cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' },
    ])
    // A company the API names: its page on the same period.
    const who = document.getElementById('de-la-cine')!
    const upper = within(who).getAllByRole('link', { name: 'Upper Level SRL' })[0]!
    expect(upper).toHaveAttribute('href', '/procurement/suppliers/30153499')
    expect(JSON.parse(upper.getAttribute('data-search') ?? '{}')).toEqual({ year: 2025 })
    expect(analyticsSearches(who)).toContainEqual({ cumparator: 4364446, perioada: 2025 })
    // Every year's lists: the direct purchases from 2018 through SEAP's cutoff, the contracts from the page's first year.
    const head = screen.getByRole('heading', { level: 1 }).closest('section')!
    expect(analyticsSearches(head)).toContainEqual({ tip: 'contracte', cumparator: 4364446, perioada: '2018-01..2026-12', dupa: 'inregistrari' })
  })

  it('makes a supplier’s lei the way to the purchases behind them, only where its name is a link and the list is in lei', () => {
    const base = buyerProfile()
    const rows = [
      ...base.directSuppliers!.rows.slice(0, 1),
      { cui: '30111222', count: 3, value: 900_000, share: 0.05, displayKind: 'person_masked', displayName: 'Ion P*** PFA' },
      { cui: 'natural_person', count: 50, value: 800_000, share: 0.04, displayKind: null, displayName: null },
    ]
    const list = () => within(document.getElementById('de-la-cine')!).getByRole('list', { name: /Primii furnizori/u })
    const view = render(page({}, { choice: 2025, profile: buyerProfile({ directSuppliers: { rankedBy: 'value', rows } }) }))
    const [named, masked, group] = [...list().querySelectorAll('li')]
    // The name's page, then the amount's purchases: this institution, this firm, the page's period. Its name says both and how much.
    expect(within(named!).getAllByRole('link')).toHaveLength(2)
    const amount = within(named!).getByRole('link', { name: /^4,6\smil\.\slei\s*\(ce a cumpărat Orașul Otopeni direct de la Upper Level SRL în perioadă, în analiză\)$/u })
    expect(analyticsSearches(named!)).toEqual([{ cumparator: 4364446, furnizor: 30153499, perioada: 2025, dupa: 'inregistrari' }])
    expect(amount).toHaveAttribute('data-analytics-link', 'pair-direct')
    for (const row of [masked, group]) {
      expect(row!.querySelector('a')).toBeNull()
      expect(row).toHaveTextContent(/00\.000\slei$/u)
    }
    view.unmount()
    render(page({}, { choice: 2025, profile: buyerProfile({ directSuppliers: { rankedBy: 'count', rows } }) }))
    expect(analyticsSearches(list())).toEqual([])
  })

  it('says the year of the largest purchases when the period spans two, and not within one', () => {
    const largest = () => document.getElementById('cele-mai-mari')!
    const view = render(page())
    expect(visibleText(largest())).toMatch(/2 iun\.Vezi/u)
    view.unmount()
    render(page({}, { choice: 'recent', profile: buyerProfile({ period: recentPeriod('2026-05') }), records: buyerRecords() }))
    expect(visibleText(largest())).toMatch(/2 iun\. 2025Vezi/u)
  })

  it('keeps another year’s largest purchases from under the figures still shown', () => {
    const client = createTestQueryClient()
    const at = (initial: ProcurementBuyerInitialData) => (
      <QueryClientProvider client={client}>
        <TooltipProvider>
          <ProcurementBuyerPage cui="4364446" search={{}} initial={initial} />
        </TooltipProvider>
      </QueryClientProvider>
    )
    const links = () => document.querySelectorAll('#cele-mai-mari a[href^="/procurement/direct-acquisitions/"]')
    const view = render(at(INITIAL))
    expect(links().length).toBeGreaterThan(0)
    // 2024 is picked: its purchases are read, its figures are not, and 2025's stay in view.
    view.rerender(at({ choice: 2024, records: buyerRecords() }))
    expect(links()).toHaveLength(0)
  })

  it('names each band by its title’s words alone, the marker’s button beside them', () => {
    render(page())
    for (const [id, name] of [
      ['ani', 'Achizițiile, an de an'],
      ['de-la-cine', 'De la cine cumpără direct'],
    ] as const) {
      const band = screen.getByRole('region', { name })
      expect(band).toHaveAttribute('id', id)
      expect(within(band).getByRole('heading', { level: 2, name }).querySelector('button')).toBeNull()
      expect(within(band).getByRole('button', { name: 'Despre aceste cifre' })).toBeInTheDocument()
    }
  })

  describe('in the page’s language', () => {
    it('leaves no way out of the English page that drops the language', async () => {
      address.locale = 'en'
      categoriesRead.mockResolvedValue(CATEGORIES)
      render(page())
      await within(document.getElementById('ce')!).findByRole('link', { name: 'Upper Level SRL' })
      const internal = [...document.querySelectorAll('a[href^="/"]')]
      expect(internal.length).toBeGreaterThan(20)
      expect(internal.filter((link) => !link.getAttribute('data-search')?.includes('"lang":"en"')).map((link) => link.getAttribute('href'))).toEqual([])
    })

    /** The searches written by the links to one kind of page, once each. */
    const searchesOf = (root: ParentNode, selector: string) => [...new Set([...root.querySelectorAll(selector)].map((link) => link.getAttribute('data-search')))]
    const none = { count: 0, valued: 0, value: null, suppliers: 0 }

    /** The page's own links that lose the language; the ones into the analysis are all one part's (`AnalyticsLink`). */
    const bare = () =>
      [...document.querySelectorAll('a[href^="/"]:not([data-analytics-link])')]
        .filter((link) => !link.getAttribute('data-search')?.includes('"lang":"en"'))
        .map((link) => link.getAttribute('href'))

    it('loses it on no way out of the English page, the way back included', async () => {
      address.locale = 'en'
      awardsRead.mockResolvedValue(awards([notice({ title: 'Servicii de deszăpezire' })]))
      marksRead.mockResolvedValue({ total: 5, rows: Array.from({ length: 5 }, (_, index) => ({ id: `x:ca:9:${index}`, day: '2025-03-04', title: null, amount: 1000 })) })
      render(page())
      await screen.findByRole('link', { name: 'Servicii de deszăpezire' })
      await waitFor(() => expect(document.querySelector('a[href="/procurement/contract-awards/x:ca:9:0"]')).not.toBeNull())
      expect(document.querySelector('a[href="/procurement"]')).not.toBeNull()
      expect(bare()).toEqual([])
    })

    it('keeps an English reader in English on the suppliers and the budget, with the page’s year and nothing else', async () => {
      address.locale = 'en'
      awardsRead.mockResolvedValue(
        awards([
          notice({}),
          notice({
            recordId: 'e_licitatie:ca:100235:550012',
            noticeNo: 'CAN2',
            winners: [{ order: 1, displayKind: 'company', fiscalCode: '14837428', name: 'CONSTRUCT TEST SRL', disclosed: false }],
          }),
        ]),
      )
      render(page({ timp: 'luni' }))
      expect(searchesOf(document, 'a[href^="/entities/"]')).toEqual(['{"lang":"en"}'])
      // The largest direct purchases: the language alone.
      expect(searchesOf(document, '#cele-mai-mari a[href^="/procurement/direct-acquisitions/"]')).toEqual(['{"lang":"en"}'])
      const who = document.getElementById('de-la-cine')!
      expect(searchesOf(who, 'ol a[href^="/procurement/suppliers/"]')).toEqual(['{"year":2025,"lang":"en"}'])
      expect(searchesOf(who, 'table a[href^="/procurement/suppliers/"]')).toEqual(['{"lang":"en"}'])
      const awarded = document.getElementById('contracte')!
      await waitFor(() => expect(searchesOf(awarded, 'a[href="/procurement/suppliers/14837428"]')).toEqual(['{"year":2025,"lang":"en"}']))
      expect(searchesOf(awarded, 'a[href="/procurement/contract-awards/winners/14837428"]')).toEqual(['{"year":2025,"lang":"en"}'])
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
    const bucket = (key: string, displayKind: string | null, displayName: string | null, share: string) => ({
      key,
      kind: 'top',
      displayKind,
      displayName,
      recordCount: '3',
      valueSum: '120000',
      shareOfScope: share,
    })
    raw.directSuppliers = [
      {
        rankedBy: 'value',
        buckets: [bucket('30153499', 'company', 'Upper Level SRL', '0.4'), bucket(person, 'code_only', null, '0.2'), bucket('30111222', 'person_masked', 'Ion P*** PFA', '0.1')],
      },
    ]
    raw.awardSuppliers = [{ rankedBy: 'count', buckets: [bucket(person, 'company', 'ION POPESCU', '0.5'), bucket('16634489', 'company', 'Construct & Acting SRL', '0.5')] }]
    raw.spanSuppliers = [
      {
        rankedBy: 'value',
        buckets: [
          bucket(person, 'company', 'ION POPESCU', '0.5'),
          bucket('9813902', 'company', 'Costalex Construct SRL', '0.3'),
          bucket('17046193', 'company', 'East Point Energy SRL', '0.2'),
        ],
      },
    ]
    const keys = api.buyerKeysOf(raw)
    const years = [
      {
        points: [
          { bucket: '2024', value: '100' },
          { bucket: '2025', value: '100' },
        ],
      },
    ]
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

  it('says a year with no record once, instead of empty bands', () => {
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
    const nothing = buyerProfile({
      direct: none,
      awards: none,
      frameworks: 0,
      procedures: [],
      directYears: [],
      awardYears: [],
      identity: { ...buyerProfile().identity, entityType: null },
    })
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
    // No supplier is named by the spine: a direct-purchase firm keeps its bucket's gated name (DA-009).
    const who = within(document.getElementById('de-la-cine')!)
    expect(who.getAllByText('Upper Level SRL').length).toBeGreaterThan(0)
  })

  it('names each row by its own source when one code is a period seller with no gated name and a years seller (DA-009)', () => {
    const base = buyerProfile()
    const years = base.supplierYears[0]!
    const profile = buyerProfile({
      names: new Map([['30153499', 'SPINE NAME SRL']]),
      daNames: new Map([['30153499', 'YEARS NAME SRL']]),
      directSuppliers: { rankedBy: 'value', rows: base.directSuppliers!.rows.map((row) => (row.cui === '30153499' ? { ...row, displayName: null } : row)) },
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
    expect(document.getElementById('de-la-cine')!.textContent).not.toContain('SPINE NAME')
    expect(screen.getAllByText(/YEARS NAME/iu).length).toBeGreaterThan(0)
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

  describe('„Contractele": the money, the procedures and the list by notice', () => {
    const band = () => document.getElementById('contracte')!

    it('reads the period’s awards in the browser and links only a winner the API names as a company', async () => {
      awardsRead.mockResolvedValue(
        awards([
          notice({}),
          notice({
            recordId: 'e_licitatie:ca:100235:550012',
            noticeNo: 'CAN2',
            title: 'Servicii de deszăpezire',
            winners: [{ order: 1, displayKind: 'person_masked', fiscalCode: '30111222', name: 'Ion P*** PFA', disclosed: true }],
          }),
          notice({
            recordId: 'e_licitatie:ca:100236:550013',
            noticeNo: 'CAN3',
            title: 'Furnituri de birou',
            status: 'identity_review',
            additive: false,
            winners: [
              { order: 1, displayKind: 'code_only', fiscalCode: '30111223', name: null, disclosed: false },
              { order: 2, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null },
            ],
            winnerCount: 2,
          }),
        ]),
      )
      render(page())
      expect(await within(band()).findByText('Servicii de deszăpezire')).toBeInTheDocument()
      expect(awardsRead.mock.calls[0]?.[0]).toMatchObject({ side: 'institution', cui: '4364446', window: { from: '2025-01-01', to: '2025-12-31' }, sort: 'awardDayDesc' })
      const hrefs = within(band())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
      expect(hrefs).toContain('/procurement/contract-awards/e_licitatie:ca:100234:550011')
      expect(hrefs).toContain('/procurement/suppliers/14837428')
      expect(hrefs.some((href) => href?.includes('30111222') || href?.includes('30111223'))).toBe(false)
      expect(band()).toHaveTextContent('Ion P*** PFA (CUI 30111222)')
      expect(band()).toHaveTextContent('CUI 30111223 (nume nepublicat), Câștigător nepublicat')
      expect(band()).toHaveTextContent('în verificare')
    })

    it('says one notice’s contracts once, with what counts, and opens them in place', async () => {
      const winner = (code: string, name: string) => [{ order: 1, displayKind: 'company', fiscalCode: code, name, disclosed: true }]
      awardsRead.mockResolvedValue(
        awards([
          notice({ recordId: 'x:ca:1:1', title: 'Reactivi de laborator', amountLei: '1000000', winners: winner('14837428', 'ALFA TEST SRL') }),
          notice({ recordId: 'x:ca:1:2', title: 'Reactivi de laborator', amountLei: '500000', winners: winner('14837429', 'BETA TEST SRL') }),
          notice({
            recordId: 'x:ca:1:3',
            title: 'Reactivi de laborator',
            amountLei: '9000000',
            valueKind: 'framework_ceiling',
            contractKind: 'framework_agreement',
            winners: winner('14837420', 'GAMA TEST SRL'),
          }),
        ]),
      )
      render(page())
      expect(await within(band()).findAllByText('Reactivi de laborator')).toHaveLength(1)
      // The two contracts are added, the framework's ceiling is not.
      expect(band()).toHaveTextContent('1,5 mil. lei')
      expect(band()).toHaveTextContent('Alfa Test SRL, Beta Test SRL și încă o firmă')
      const open = within(band()).getByRole('button', { name: /2 contracte, 1 acord-cadru/u })
      expect(open).toHaveAttribute('aria-expanded', 'false')
      fireEvent.click(open)
      expect(open).toHaveAttribute('aria-expanded', 'true')
      expect(band()).toHaveTextContent('cel mult 9,0 mil. lei')
      expect(within(band()).getByRole('link', { name: /Beta Test SRL/u })).toHaveAttribute('href', '/procurement/contract-awards/x:ca:1:2')
    })

    it('says at every width what an amount is, and an unnamed winner as unnamed, never as one with no code', async () => {
      const withheld = [{ order: 1, displayKind: 'withheld', fiscalCode: null, name: null, disclosed: null }]
      awardsRead.mockResolvedValue(
        awards([
          notice({ recordId: 'x:ca:1:1', winners: withheld }),
          notice({ recordId: 'x:ca:1:2', winners: withheld, valueKind: 'framework_ceiling', contractKind: 'framework_agreement', status: 'amount_review' }),
        ]),
      )
      render(page())
      expect(await within(band()).findByText('Câștigători nepublicați')).toBeInTheDocument()
      expect(band()).not.toHaveTextContent('fără cod românesc')
      fireEvent.click(within(band()).getByRole('button', { name: /1 contract, 1 acord-cadru/u }))
      const note = within(band()).getByText('în verificare')
      expect(note.className).not.toContain('max-sm:hidden')
      expect(band()).toHaveTextContent('cel mult')
    })

    it('says the money awarded, and a framework agreement’s ceiling apart, never added up', async () => {
      awardsRead.mockResolvedValue(awards([notice({})]))
      totalsRead.mockResolvedValue(mapBuyerContractAwardTotals(rawTotals().totals[0]!))
      render(page())
      await waitFor(() => expect(band().querySelector('dl')).not.toBeNull())
      expect(totalsRead.mock.calls[0]?.[0]).toEqual({ cui: '4364446', from: '2025-01-01', to: '2025-12-31' })
      const money = band().querySelector('dl')!
      expect(money).toHaveTextContent('12,3 mil. lei')
      expect(money).toHaveTextContent(/Suma a \d+ (de )?contracte: valoarea atribuită, nu banii plătiți\./u)
      expect(money.textContent).not.toMatch(/57,3/u)
    })

    it('keeps the list when the money is not served, and says only the money unavailable', async () => {
      awardsRead.mockResolvedValue(awards([notice({ title: 'Servicii de deszăpezire' })]))
      totalsRead.mockRejectedValue(new CaTotalsOffError())
      render(page())
      expect(await within(band()).findByText('Sumele în lei nu sunt disponibile acum.')).toBeInTheDocument()
      expect(await within(band()).findByText('Servicii de deszăpezire')).toBeInTheDocument()
      expect(band().querySelector('dl')).toBeNull()
    })

    it('draws the contracts from a handful up, and says how many the drawing holds', async () => {
      const marks = (count: number) => ({
        total: count,
        rows: Array.from({ length: count }, (_, index) => ({ id: `x:ca:9:${index}`, day: '2025-03-04', title: `Contract ${index}`, amount: 1000 * (index + 1) })),
      })
      awardsRead.mockResolvedValue(awards([notice({})]))
      marksRead.mockResolvedValue(marks(4))
      const few = render(page())
      await within(band()).findByText('Reabilitare școala gimnazială nr. 2')
      expect(band().querySelector('figure[role="img"]')).toBeNull()
      few.unmount()
      marksRead.mockResolvedValue(marks(6))
      render(page())
      expect(await within(band()).findByRole('img', { name: 'Contractele din 2025, după dată și valoare' })).toBeInTheDocument()
      expect(within(band()).getByRole('link', { name: /Contract 5/u })).toHaveAttribute('href', '/procurement/contract-awards/x:ca:9:5')
    })

    it('says when the list holds only a part of the period', async () => {
      awardsRead.mockResolvedValue({ ...awards([notice({})]), total: 1260 })
      render(page())
      expect(await within(band()).findByText('Aici sunt 1 din 1.260 de înregistrări ale perioadei.')).toBeInTheDocument()
    })

    it('says of a year before the floor that it is not published yet, never „none"', async () => {
      awardsRead.mockResolvedValue({ ...awards([]), floor: '2021-01-01' })
      render(page({}, { choice: 2020, profile: buyerProfile({ period: yearPeriod(2020), directPrev: null }) }))
      expect(await within(band()).findByText(/Contractele atribuite înainte de .*2021 nu sunt încă publicate\./u)).toBeInTheDocument()
      expect(band()).not.toHaveTextContent('Niciun contract atribuit')
    })

    it('tells none, unavailable and a failed read apart', async () => {
      awardsRead.mockResolvedValue(awards([]))
      const none = render(page())
      expect(await within(band()).findByText('Niciun contract atribuit în 2025.')).toBeInTheDocument()
      none.unmount()
      awardsRead.mockRejectedValue(new CaRecordsOffError())
      const off = render(page())
      expect(await within(band()).findByText('Contractele atribuite nu sunt disponibile acum.')).toBeInTheDocument()
      off.unmount()
      awardsRead.mockRejectedValue(new Error('statement timeout'))
      render(page())
      expect(await within(band()).findByRole('alert')).toHaveTextContent('Cifrele nu s-au încărcat.')
      expect(band()).not.toHaveTextContent('Niciun contract atribuit')
    })
  })
})
