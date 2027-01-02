import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { supplierRecordsSearch } from '@/features/procurement/lib/home-links'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import type { CompanyDirectRead, CompanyProcurementRead } from '@/features/private-companies/lib/company-procurement-read'
import { fetchNgoBuyerDirect, fetchNgoPnrrProjects, type NgoBuyerDirectRead, type NgoPnrrRead } from '../public-money-api'
import { publicMoneyBlocks, useNgoPublicMoney, type NgoPublicMoney } from '../public-money'
import { NgoPublicMoneyBand } from './public-money-band'

vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))
const graphql = vi.hoisted(() => ({ calls: [] as { query: string; variables: unknown; options: unknown }[], answer: null as unknown }))
vi.mock('@/lib/graphql/graphql-client', () => ({
  graphqlQuery: (query: string, variables: unknown, options: unknown) => {
    graphql.calls.push({ query, variables, options })
    return Promise.resolve(graphql.answer)
  },
}))
/** The language of the page's address: Romanian unless a test says otherwise. */
const address = vi.hoisted(() => ({ locale: 'ro' }))
// A link as its address: the route, its params and its search, so a test reads where it leads.
vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: address.locale } }]),
  Link: ({ children, to, params, search, className }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown; readonly className?: string }) => (
    <a href={Object.entries(params ?? {}).reduce((path, [key, value]) => path.replace(`$${key}`, value), to)} data-search={search === undefined ? undefined : JSON.stringify(search)} className={className}>
      {children}
    </a>
  ),
}))

const CUI = '38075655'
const PNRR: NgoPnrrRead = {
  total: 1,
  projects: [{ projectKey: 'pnrr-project-v1:abc', contractTitle: 'Digitalizarea asociației', componentCode: 'C7', status: 'FINALIZAT', startDate: '2025-07-22', endDate: '2026-04-29', euContributionRon: 186770.41 }],
}
const DIRECT: CompanyDirectRead = {
  stats: { count: 268, withValue: 268, firstMonth: '2021-03', lastMonth: '2026-05', authoritiesRankedBy: 'value' },
  topAuthorities: [
    { cui: '4267117', name: 'SCOALA GIMNAZIALA NR. 1', amountRon: 120000, count: 12 },
    { cui: null, name: null, amountRon: 5000, count: 1 },
  ],
  topCategories: [],
  recent: [],
}
const SUPPLIER: CompanyProcurementRead = {
  window: { from: '2021-03', to: '2026-05' },
  directAcquisitions: { status: 'ready', value: DIRECT },
  contracts: { status: 'ready', value: { count: 4, withValue: 4, awardsAsOf: '2026-11-28', floor: '2007-01-01', recent: [] } },
}
const BUYER: NgoBuyerDirectRead = { purchases: 20, counted: 18, countedValue: 255640, dataAsOf: '2026-12-01T08:49:51Z', years: [2023, 2026] }
const NONE: NgoPublicMoney = {
  pnrr: { status: 'ready', value: { total: 0, projects: [] } },
  supplier: { status: 'ready', value: { window: { from: null, to: null }, directAcquisitions: { status: 'ready', value: { ...DIRECT, stats: { ...DIRECT.stats, count: 0 }, topAuthorities: [] } }, contracts: { status: 'ready', value: null } } },
  buyer: { status: 'ready', value: { purchases: 0, counted: 0, countedValue: null, dataAsOf: '2026-12-01', years: null } },
}
const ALL: NgoPublicMoney = { pnrr: { status: 'ready', value: PNRR }, supplier: { status: 'ready', value: SUPPLIER }, buyer: { status: 'ready', value: BUYER } }

const block = (name: string) => screen.getByRole('region', { name })
const linkTo = (container: HTMLElement, name: RegExp) => within(container).getByRole('link', { name })

beforeEach(() => {
  address.locale = 'ro'
})

describe('publicMoneyBlocks', () => {
  it('draws a source only once it lists records, or failed — never while pending, never for none', () => {
    expect(publicMoneyBlocks({ pnrr: { status: 'pending' }, supplier: { status: 'pending' }, buyer: { status: 'pending' } })).toEqual([])
    expect(publicMoneyBlocks(NONE)).toEqual([])
    expect(publicMoneyBlocks(ALL)).toEqual(['pnrr', 'supplier', 'buyer'])
    const retry = () => undefined
    expect(publicMoneyBlocks({ ...NONE, pnrr: { status: 'failed', retry } })).toEqual(['pnrr'])
  })

  it('draws direct purchases only where the analysis counts records', () => {
    const uncounted: CompanyProcurementRead = {
      ...SUPPLIER,
      directAcquisitions: { status: 'ready', value: { ...DIRECT, stats: { ...DIRECT.stats, count: 0, withValue: 0 } } },
      contracts: { status: 'ready', value: null },
    }
    expect(publicMoneyBlocks({ ...NONE, supplier: { status: 'ready', value: uncounted } })).toEqual([])
  })
})

describe('NgoPublicMoneyBand', () => {
  it('draws no band where no source lists the organisation', () => {
    render(<NgoPublicMoneyBand cui={CUI} money={NONE} />)
    expect(screen.queryByRole('region', { name: 'Bani publici' })).not.toBeInTheDocument()
  })

  it('says in two words that a PNRR title is not shown, and why once; one the source does not have keeps its own words', () => {
    const untitled = { ...PNRR.projects[0]!, contractTitle: null }
    const draw = (...projects: NgoPnrrRead['projects']) => render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, pnrr: { status: 'ready', value: { total: projects.length, projects } } }} />)
    const { unmount } = draw({ ...untitled, contractTitleWithheld: 'privacy' }, { ...untitled, projectKey: 'pnrr-project-v1:def', startDate: '2023-01-10', contractTitleWithheld: 'privacy' })
    const links = within(block('Beneficiar PNRR')).getAllByRole('link', { name: /^Titlu neafișat/u })
    expect(links).toHaveLength(2)
    expect(links[0]!.textContent).not.toBe(links[1]!.textContent)
    expect(screen.getAllByText('Titlul nu este afișat, deoarece poate conține numele unei persoane.')).toHaveLength(1)
    unmount()

    draw({ ...untitled, contractTitleWithheld: null })
    expect(linkTo(block('Beneficiar PNRR'), /^Proiect fără titlu publicat/u)).toBeInTheDocument()
    expect(screen.queryByText(/nu este afișat/u)).not.toBeInTheDocument()
  })

  it('links each source to its full page on the CUI: the PNRR projects, the supplier, its contracts and direct purchases, the buyer', () => {
    render(<NgoPublicMoneyBand cui={CUI} money={ALL} />)
    const pnrr = block('Beneficiar PNRR')
    expect(within(pnrr).getByTestId('ngo-pnrr-total')).toHaveTextContent('1 proiect PNRR')
    // Every amount carries its unit: the project's EU funding in lei, as MIPE serves it.
    expect(linkTo(pnrr, /Digitalizarea asociației/)).toHaveTextContent(/186[.,]770 lei/)
    expect(linkTo(pnrr, /Digitalizarea asociației/)).toHaveAttribute('href', '/pnrr/proiecte/pnrr-project-v1:abc')
    const projects = linkTo(pnrr, /Proiectele PNRR ale organizației/)
    expect(projects).toHaveAttribute('href', '/pnrr')
    expect(JSON.parse(projects.dataset.search!)).toEqual({ view: 'projects', beneficiaryCui: CUI })

    const supplier = block('Furnizor în achiziții publice')
    expect(within(supplier).getByTestId('ngo-supplier-direct')).toHaveTextContent('268 de achiziții directe')
    // Four records not all on the page read: one count, said to hold framework agreements too, with its own window.
    expect(within(supplier).getByTestId('ngo-supplier-contracts')).toHaveTextContent('4 contracte atribuite și acorduri-cadru')
    expect(within(supplier).getByTestId('ngo-supplier-contracts')).toHaveTextContent(/Din 1 \S+ 2007, după data atribuirii\./)
    // The direct purchases' months under their own figure only.
    expect(within(supplier).getByTestId('ngo-supplier-direct')).toHaveTextContent(/Achizițiile directe de la organizație, .*2021 – .*2026\./)
    expect(linkTo(supplier, /furnizor al statului/)).toHaveAttribute('href', `/procurement/suppliers/${CUI}`)
    expect(linkTo(supplier, /Contractele atribuite organizației/)).toHaveAttribute('href', `/procurement/contract-awards/winners/${CUI}`)
    const direct = linkTo(supplier, /Achizițiile directe din/)
    expect(direct).toHaveAttribute('href', '/procurement/analytics')
    // The supplier filter, every year from the comparable start: the company profile's own address (`supplierRecordsSearch`).
    expect(JSON.parse(direct.dataset.search!)).toEqual(JSON.parse(JSON.stringify(supplierRecordsSearch(CUI, null, 'direct'))))
    expect(String(JSON.parse(direct.dataset.search!).furnizor)).toBe(CUI)
    // A named institution leads to its page; one published without a name or CUI is said so, and leads nowhere.
    expect(linkTo(supplier, /SCOALA GIMNAZIALA NR\. 1/)).toHaveAttribute('href', '/procurement/institutions/4267117')
    // Ranked by value: in lei, excluding VAT, each amount with its unit.
    expect(within(supplier).getByText('Cumpărătorii principali, după valoare (lei, fără TVA)')).toBeInTheDocument()
    expect(linkTo(supplier, /SCOALA GIMNAZIALA NR\. 1/)).toHaveTextContent(/120[.,]000 lei/)
    expect(within(supplier).getByText('Instituție fără nume publicat')).toBeInTheDocument()

    const buyer = block('Cumpărător în achiziții publice')
    expect(within(buyer).getByTestId('ngo-buyer-direct')).toHaveTextContent('20 de achiziții directe')
    expect(within(buyer).getByTestId('ngo-buyer-value')).toHaveTextContent(/fără TVA, valoarea însumată de SEAP/)
    expect(within(buyer).getByText('Valoarea însumată cuprinde 18 din cele 20.')).toBeInTheDocument()
    // The years the purchases span, as the API groups them: the institution page opens on the last 12 months.
    expect(within(buyer).getByText('Achizițiile directe ale organizației în SEAP, 2023–2026.')).toBeInTheDocument()
    expect(linkTo(buyer, /Organizația ca cumpărător/)).toHaveAttribute('href', `/procurement/institutions/${CUI}`)
  })

  it('keeps an English reader in English on every link, and adds nothing to a Romanian one', () => {
    const searches = () => screen.getAllByRole('link').map((link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>)
    const romanian = render(<NgoPublicMoneyBand cui={CUI} money={ALL} />)
    expect(searches().some((search) => 'lang' in search)).toBe(false)
    romanian.unmount()
    address.locale = 'en'
    render(<NgoPublicMoneyBand cui={CUI} money={ALL} />)
    expect(searches().length).toBeGreaterThan(6)
    expect(searches().every((search) => search.lang === 'en')).toBe(true)
  })

  it('never links or prints a 13-digit code, and a value-ranked row with no amount shows no figure (privacy, owner 30 November 2026)', () => {
    // A synthetic code that fails the CNP check digit: what a personal code would look like in a ranking's key.
    const PERSONAL = '1809901221140'
    const direct: CompanyDirectRead = {
      ...DIRECT,
      topAuthorities: [
        { cui: PERSONAL, name: null, amountRon: 9000, count: 3 },
        { cui: PERSONAL, name: 'SCOALA CU COD GRESIT', amountRon: null, count: 7 },
      ],
    }
    const { container } = render(
      <NgoPublicMoneyBand cui={CUI} money={{ ...NONE, supplier: { status: 'ready', value: { ...SUPPLIER, directAcquisitions: { status: 'ready', value: direct } } } }} />,
    )
    expect(container.textContent).not.toContain(PERSONAL)
    for (const link of container.querySelectorAll('a')) {
      expect(link.getAttribute('href') ?? '').not.toContain(PERSONAL)
      expect(link.dataset.search ?? '').not.toContain(PERSONAL)
    }
    const supplier = block('Furnizor în achiziții publice')
    expect(within(supplier).getByText('Instituție fără nume publicat')).toBeInTheDocument()
    expect(within(supplier).queryByRole('link', { name: /SCOALA CU COD GRESIT/ })).not.toBeInTheDocument()
    // Ranked by value with no amount: a dash, never its count of 7 standing in for money.
    const row = within(supplier).getByText('SCOALA CU COD GRESIT').parentElement!
    expect(row).toHaveTextContent(/—$/)
    expect(row).not.toHaveTextContent('7')
  })

  it('draws no supplier link from a failed read: a failed part with no awards says only that it could not be read', () => {
    const failedDirect: CompanyProcurementRead = { ...SUPPLIER, directAcquisitions: { status: 'failed' }, contracts: { status: 'ready', value: null } }
    expect(publicMoneyBlocks({ ...NONE, supplier: { status: 'ready', value: failedDirect } })).toEqual(['supplier'])
    render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, supplier: { status: 'ready', value: failedDirect } }} />)
    const supplier = block('Furnizor în achiziții publice')
    expect(within(supplier).queryAllByRole('link')).toHaveLength(0)
    expect(supplier).toHaveTextContent('O parte din datele SEAP nu s-a încărcat.')
    expect(within(supplier).queryByTestId('ngo-supplier-direct')).not.toBeInTheDocument()
  })

  it('says the contract awards as the one served total, framework agreements included, never split on the page', () => {
    const row = (framework: boolean) => ({ id: String(Math.random()), grain: 'contract' as const, title: 'x', authority: { cui: null, name: null }, valueRon: null, date: '2025-01-01', ...(framework ? { framework: true } : {}) })
    const read: CompanyProcurementRead = {
      ...SUPPLIER,
      contracts: { status: 'ready', value: { count: 3, withValue: 3, awardsAsOf: '2026-11-28', floor: '2018-01-01', recent: [row(false), row(false), row(true)] } },
    }
    render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, supplier: { status: 'ready', value: read } }} />)
    const supplier = block('Furnizor în achiziții publice')
    expect(within(supplier).getByTestId('ngo-supplier-contracts')).toHaveTextContent(/^3 contracte atribuite și acorduri-cadru/)
    expect(within(supplier).queryByTestId('ngo-supplier-frameworks')).not.toBeInTheDocument()
  })

  it('says beside a number of purchases that holds January to March 2018 why it does not compare (owner, 25 December 2026)', () => {
    const early: CompanyProcurementRead = { ...SUPPLIER, directAcquisitions: { status: 'ready', value: { ...DIRECT, stats: { ...DIRECT.stats, firstMonth: '2018-02' } } } }
    const { rerender } = render(<NgoPublicMoneyBand cui={CUI} money={{ ...ALL, supplier: { status: 'ready', value: early }, buyer: { status: 'ready', value: { ...BUYER, years: [2018, 2026] } } }} />)
    expect(screen.getAllByText(/portalul vechi SEAP/u)).toHaveLength(2)
    rerender(<NgoPublicMoneyBand cui={CUI} money={ALL} />)
    expect(screen.queryByText(/portalul vechi SEAP/u)).toBeNull()
  })

  it('names no supplier in the buyer block: its own purchases are counted and summed, never listed (D6, privacy)', () => {
    render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, buyer: { status: 'ready', value: BUYER } }} />)
    const buyer = block('Cumpărător în achiziții publice')
    expect(within(buyer).queryByRole('list')).not.toBeInTheDocument()
    expect(within(buyer).getAllByRole('link')).toHaveLength(1)
  })

  it('leaves the contract list out where the API lists none, and the direct purchases where it has none', () => {
    const contractsOnly: CompanyProcurementRead = {
      ...SUPPLIER,
      directAcquisitions: { status: 'ready', value: { ...DIRECT, stats: { ...DIRECT.stats, count: 0 }, topAuthorities: [] } },
    }
    render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, supplier: { status: 'ready', value: contractsOnly } }} />)
    const supplier = block('Furnizor în achiziții publice')
    expect(within(supplier).queryByTestId('ngo-supplier-direct')).not.toBeInTheDocument()
    expect(within(supplier).queryByRole('link', { name: /Achizițiile directe din/ })).not.toBeInTheDocument()
    expect(linkTo(supplier, /Contractele atribuite organizației/)).toBeInTheDocument()
  })

  it('says a failed read failed — never „none" — and reads it again on request', () => {
    const retry = vi.fn()
    render(<NgoPublicMoneyBand cui={CUI} money={{ ...NONE, pnrr: { status: 'failed', retry } }} />)
    const alert = within(block('Beneficiar PNRR')).getByRole('alert')
    expect(alert).toHaveTextContent('Proiectele PNRR nu s-au încărcat.')
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(retry).toHaveBeenCalled()
  })
})

describe('useNgoPublicMoney', () => {
  beforeEach(() => {
    graphql.calls = []
  })

  it('reads nothing for a profile without a CUI (one read by registry number), and makes no procurement query the publication watch would see', async () => {
    const client = createTestQueryClient()
    const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useNgoPublicMoney(null), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(graphql.calls).toEqual([])
    expect(publicMoneyBlocks(result.current)).toEqual([])
    expect(client.getQueryCache().getAll().filter((query) => query.queryKey[0] === 'procurement')).toEqual([])
  })

  it('keeps the buyer read under the watched procurement root, by the direct-purchase rules (D6)', async () => {
    graphql.answer = { procurementDaTotals: { overall: { countedValue: null, countedCount: '0', purchaseCount: '0' }, groups: [], dataAsOf: 'x', meta: { disclosureKey: 'k' } } }
    const client = createTestQueryClient()
    const wrapper = ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    renderHook(() => useNgoPublicMoney(CUI), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))
    const buyer = client.getQueryCache().find({ queryKey: ['procurement', 'ngo-buyer-direct', CUI] })
    expect(buyer).toBeDefined()
    expect((buyer!.options as { readonly staleTime?: unknown }).staleTime).toBe(0)
    expect(buyer!.meta).toEqual(DA_QUERY_CACHE.meta)
  })
})

describe('the public money reads', () => {
  beforeEach(() => {
    graphql.calls = []
  })

  it('asks PNRR for the projects of the CUI as beneficiary, the count and the first few, on the public first page', async () => {
    graphql.answer = { facets: { totalCount: 1 }, projects: { edges: [{ node: { ...PNRR.projects[0], euContributionRon: '186770.41' } }] } }
    const read = await fetchNgoPnrrProjects(CUI)
    expect(read).toEqual(PNRR)
    const [call] = graphql.calls
    expect(call!.variables).toEqual({ filter: { beneficiaryCui: { eq: CUI } }, first: 3 })
    expect(call!.options).toMatchObject({ operationName: 'NgoPnrrProjects', auth: 'none' })
    // The count and the list share one filter: never paged past the first page.
    expect(call!.query).not.toMatch(/\bafter\b/)
  })

  it('asks SEAP for the direct purchases of the CUI as buyer, overall only — no group, so no supplier named', async () => {
    graphql.answer = {
      procurementDaTotals: {
        overall: { countedValue: '255640.00', countedCount: '18', purchaseCount: '20' },
        groups: [{ key: '2026' }, { key: '2023' }, { key: '2025' }],
        dataAsOf: BUYER.dataAsOf,
      },
    }
    expect(await fetchNgoBuyerDirect(CUI)).toEqual(BUYER)
    const [call] = graphql.calls
    expect(call!.variables).toEqual({ filter: { buyerFiscalCode: CUI } })
    // Grouped by year only: no party, so no supplier, is asked for.
    expect(call!.query).toMatch(/groupBy: year/)
    expect(call!.query).not.toMatch(/party|supplier/)
    // The publication it was served under, which the transport checks against the newest seen.
    expect(call!.query).toMatch(/meta \{ disclosureKey \}/)
  })
})
