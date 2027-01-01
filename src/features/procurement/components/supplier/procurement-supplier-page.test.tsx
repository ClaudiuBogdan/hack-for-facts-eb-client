import type { ReactNode } from 'react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import { fetchCompanyRegistry } from '@/features/private-companies/api/company-registry-api'
import { scopedCompanyRecordQueryKey } from '@/features/private-companies/hooks/use-scoped-company-record'
import type { AuthContextValue } from '@/lib/auth/auth-store'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { createQueryClient } from '@/lib/queryClient'
import type { ProcurementSupplierSearch } from '@/schemas/procurement-supplier'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { CompanyRegistryCapabilities } from '@/schemas/private-company-registry'
import { MOCK_REGISTRY_CAPABILITIES, MOCK_REGISTRY_ENVELOPE, registryStateEvidence } from '@/features/private-companies/mocks/fixtures/registry'
import type { ProfileAwards } from '../../api/procurement-profile-awards-api'
import { caRowOf } from '../../lib/contract-award-model'
import { READER_CATEGORIES } from '../../lib/home-categories'
import { rawRow } from '../../lib/contract-award.fixture'
import type { NoticeRow } from '../../lib/notice-groups'
import { consortiumContracts, supplierAwards, supplierContracts, supplierDirect, supplierProfile } from '../../lib/supplier.fixture'
import { CaRecordsOffError } from '../../api/procurement-contract-award-api'
import { fetchProcurementSupplier } from '../../api/procurement-supplier-api'
import { ProcurementSupplierPage, type ProcurementSupplierInitialData } from './procurement-supplier-page'
import { recentPeriod, yearPeriod } from '../../lib/profile-period.fixture'

/**
 * The firm's page's contract, as far as a unit test holds it: what the loader
 * read is in the HTML the server sends — the firm in the company profile's
 * words, its year's sales, what it was to its clients — in the owner's band
 * order, and each choice written to the URL with its default left out.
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

// The page's reads never land here: what it shows is what the loader seeded.
vi.mock('../../api/procurement-supplier-api', () => ({
  SUPPLIER_LARGEST_RECORDS: 8,
  fetchProcurementSupplier: vi.fn(() => new Promise(() => undefined)),
  fetchProcurementSupplierDirect: vi.fn(() => new Promise(() => undefined)),
}))
// The contract awards, read in the browser only (PROC-KB0Z step 1): answered here, never on a server render.
const awards = vi.hoisted(() => ({ read: vi.fn(), totals: vi.fn() }))
vi.mock('../../api/procurement-supplier-awards', async (importOriginal) => ({
  supplierAwardsRequestOf: (await importOriginal<typeof import('../../api/procurement-supplier-awards')>()).supplierAwardsRequestOf,
  fetchSupplierContractAwards: (...args: unknown[]) => awards.read(...args),
  fetchSupplierContractAwardTotals: (...args: unknown[]) => awards.totals(...args),
}))
// The awards by procedure, read in the browser only, beside the awards.
const procedures = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock('../../api/procurement-supplier-procedures', () => ({ fetchSupplierProcedures: (...args: unknown[]) => procedures.read(...args) }))
// The reader as the browser knows it: signed in unless a case says otherwise (owner, 1 December 2026: later pages are a signed-in reader's).
const SIGNED_IN: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: true, user: { id: 'reader' }, signOut: async () => {} }
const ANONYMOUS: AuthContextValue = { isEnabled: true, isLoaded: true, isSignedIn: false, user: null, signOut: async () => {} }
const auth = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children?: ReactNode }) => <>{children}</>,
}))
beforeEach(() => {
  address.locale = 'ro'
  auth.value = SIGNED_IN
  procedures.read.mockReset()
  procedures.read.mockResolvedValue({ served: true, rows: [{ key: 'Licitatie deschisa', count: 1 }], unlisted: 0, total: 1 })
  awards.read.mockReset()
  awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards() })
  awards.totals.mockReset()
  awards.totals.mockResolvedValue({ kind: 'withheld' })
})
// What the page reads in the browser past them: its awards with their notices, and its sales by category.
const reads = vi.hoisted(() => ({ awards: vi.fn(), marks: vi.fn(), categories: vi.fn() }))
vi.mock('../../api/procurement-profile-awards-api', () => ({
  fetchProfileAwards: (...args: unknown[]) => reads.awards(...args),
  fetchProfileMarks: (...args: unknown[]) => reads.marks(...args),
}))
vi.mock('../../api/procurement-category-parties-api', () => ({ fetchCategoryParties: (...args: unknown[]) => reads.categories(...args) }))
beforeEach(() => {
  for (const read of Object.values(reads)) read.mockReset().mockImplementation(() => new Promise(() => undefined))
})
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

// The ONRC registry the page pins, and the company page's own read of the firm: no request leaves the test.
const registry = vi.hoisted(() => ({
  capabilities: null as unknown,
  company: vi.fn(),
}))
vi.mock('@/features/private-companies/api/company-registry-api', () => ({
  fetchCompanyRegistry: vi.fn(async () => registry.capabilities),
  fetchCompanyRegistrationDiff: vi.fn(),
}))
vi.mock('@/features/private-companies/api/private-company-api', () => ({
  fetchPrivateCompanyProfile: (...args: unknown[]) => registry.company(...args),
}))

/** One award of the firm's list, with its notice and the institution that made it. */
function notice({ noticeNo = 'CAN1', ...raw }: Parameters<typeof rawRow>[0] & { readonly noticeNo?: string | null }): NoticeRow {
  return { ...caRowOf(rawRow(raw)), noticeNo, buyer: { kind: 'company', name: 'ORAȘUL OTOPENI', code: '4364446', authority: true } }
}
const listed = (rows: readonly NoticeRow[]): ProfileAwards => ({ floor: '2018-01-01', winnersUnnamed: false, total: rows.length, rows })
const contractsBand = () => document.getElementById('contracte')!

const INITIAL: ProcurementSupplierInitialData = { choice: 2025, profile: supplierProfile(), direct: supplierDirect() }

/** The query client of the page rendered last: a fresh one per page, as each request has its own. */
let client: QueryClient

function page(search: ProcurementSupplierSearch = {}, initial: ProcurementSupplierInitialData = INITIAL, cui = '9813902', queryClient: QueryClient = createTestQueryClient()) {
  client = queryClient
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ProcurementSupplierPage cui={cui} search={search} initial={initial} />
      </TooltipProvider>
    </QueryClientProvider>
  )
}

/** The registry's capabilities under another scope: a new edition, or an access change. */
function movedCapabilities(scopeKey: string, state: CompanyRegistryCapabilities['registry']['state'] = 'published'): CompanyRegistryCapabilities {
  return { ...MOCK_REGISTRY_CAPABILITIES, registry: { ...MOCK_REGISTRY_ENVELOPE, state, editionId: state === 'published' ? 'mock-2' : null, scopeKey } }
}

/** The firm's registry record as the company page reads it under `scopeKey`, by its own name when a test gives one. */
function companyUnder(scopeKey: string, legalName?: string): PrivateCompanyProfile {
  const record = supplierProfile().registry as PrivateCompanyProfile
  return { ...record, ...(legalName ? { legalName } : {}), registry: { ...record.registry, registry: { ...record.registry.registry, editionId: 'mock-2', scopeKey } } }
}

/** The app's own query client (a profile stays fresh in it for a minute), retries off so a failed read settles at once. */
function appQueryClient(): QueryClient {
  const queryClient = createQueryClient()
  queryClient.setDefaultOptions({ queries: { ...queryClient.getDefaultOptions().queries, retry: false } })
  return queryClient
}

/** The API's refusal of a read whose registry scope or access could not be held (`SERVICE_UNAVAILABLE` at `company`). */
const refusedByRegistry = (message: string) => new GraphQLRequestError('refused', { graphQLErrors: [{ message, extensions: { code: 'SERVICE_UNAVAILABLE' } }] })

const NO_COMPANY_PROFILE = 'Profilul de companie nu este disponibil pentru acest furnizor.'

/** The page has pinned its registry scope: its own capabilities read (keyed by the page's mount) landed and the pin took it. */
async function pinned() {
  await vi.waitFor(() => expect(client.getQueryCache().find({ queryKey: ['company-registry'], exact: false })?.state.status).toBe('success'))
  await act(async () => {})
}

async function moveRegistry(next: CompanyRegistryCapabilities) {
  registry.capabilities = next
  await act(async () => {
    await client.invalidateQueries({ queryKey: ['company-registry'] })
  })
}

const FIRM_SENTENCE = 'Societate cu răspundere limitată din Otopeni, Ilfov.'
/** What a reader sees: the text without the links' hints for assistive technology. */
function plain(element: Element | null | undefined): string {
  if (!element) return ''
  const copy = element.cloneNode(true) as Element
  copy.querySelectorAll('.sr-only').forEach((node) => node.remove())
  return copy.textContent ?? ''
}
function plainOf(html: string): string {
  const holder = document.createElement('div')
  holder.innerHTML = html
  return plain(holder)
}
const headLine = () => plain(screen.getByRole('heading', { level: 1 }).nextElementSibling)
/** The page's links into the analysis of one kind, with the question each asks. */
const analyticsLinks = (kind: string) =>
  [...document.querySelectorAll<HTMLAnchorElement>(`a[data-analytics-link="${kind}"]`)].map(
    (link) => JSON.parse(link.getAttribute('data-search') ?? '{}') as Record<string, unknown>,
  )

/** The search a navigation wrote, from the updater the page passed. */
function lastSearch(previous: Record<string, unknown> = {}): Record<string, unknown> {
  const call = navigate.mock.calls[navigate.mock.calls.length - 1]?.[0] as { readonly search: (previous: Record<string, unknown>) => Record<string, unknown> }
  return call.search(previous)
}

describe('ProcurementSupplierPage', () => {
  beforeEach(() => {
    navigate.mockReset()
    registry.capabilities = MOCK_REGISTRY_CAPABILITIES
    registry.company.mockReset()
    registry.company.mockReturnValue(new Promise(() => undefined))
  })

  it('server-renders the firm in the company profile’s words, its year and its clients', () => {
    const html = renderToStaticMarkup(page())
    expect(html).toContain('Costalex Construct SRL')
    // The registry's facts as the edition records them — legal form and place — and no year: the date ONRC
    // recorded is no founding date, so the sentence goes straight on to the year's sales.
    const text = plainOf(html)
    expect(text).toContain(`${FIRM_SENTENCE} În 2025 a vândut direct`)
    expect(html).not.toMatch(/înregistrată în|înființat|de \d+ ani/u)
    // The contract awards are read in the browser only: the server render says they are on their way, and asks for none.
    expect(text).toContain('În 2025 a vândut direct de 4,8 mil. lei, fără TVA, la 5 instituții. Contractele câștigate printr-o procedură se încarcă.')
    expect(procedures.read).not.toHaveBeenCalled()
    expect(awards.read).not.toHaveBeenCalled()
    expect(html).toContain('În procedura insolvenței.')
    expect(html).toContain('Orasul Otopeni')
    // The relationship from the institution's side.
    expect(text).toContain('firma a fost cel mai mare furnizor direct: 29% din achizițiile ei directe.')
    // Its contracts and its sales by category are the browser's own reads.
    expect(reads.awards).not.toHaveBeenCalled()
    expect(reads.categories).not.toHaveBeenCalled()
    expect(html).toContain('href="/companies/9813902"')
    expect(html).toContain(
      'Datele merg până în iunie 2026. Ne oprim la ultima lună încheiată care are cel puțin jumătate din înregistrările unei luni obișnuite. Decembrie intră abia când avem tot anul. Se mai pot adăuga înregistrări.',
    )
    expect(html.split('Ne oprim la ultima lună')).toHaveLength(2)
  })

  it('lists the bands in the owner’s order (29 December 2026), the sales first and how to read them last', async () => {
    const { unmount } = render(page())
    await pinned()
    const bands = () =>
      within(screen.getByRole('navigation', { name: 'Secțiunile paginii' }))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    expect(bands()).toEqual(['#vanzari', '#clienti', '#ce', '#contracte', '#cele-mai-mari', '#despre'])
    // Every way within the page leads to a part that is on it.
    for (const link of document.querySelectorAll('a[href^="#"]')) expect(document.querySelector(link.getAttribute('href')!)).not.toBeNull()
    unmount()
    // Partners only for a firm that has them, with what they mean for its money.
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    render(page({}, { choice: 2025, profile: supplierProfile() }))
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Cel mai des, cu Dexamart: de 6 ori.'))
    expect(contractsBand().textContent).toContain('SEAP publică valoarea întregului contract, nu partea fiecărei firme: suma firmei nu le cuprinde.')
  })

  it('never says a firm sold nothing while its contract awards are not read: no direct purchases, awards unknown', async () => {
    const base = supplierProfile()
    const profile = supplierProfile({
      direct: { ...base.direct, count: 0, valued: 0, value: null, clients: 0 },
      directYears: base.directYears.map((point) => ({ ...point, count: 0, value: null })),
      directClients: { ...base.directClients, rows: [] },
      directCounties: [],
    })
    const html = renderToStaticMarkup(page({}, { choice: 2025, profile, direct: supplierDirect() }))
    expect(html).toContain('Nu apare în achizițiile directe (SEAP) din 2018 încoace. Contractele câștigate printr-o procedură se încarcă.')
    expect(html).toContain('Nicio achiziție directă în 2025. Contractele câștigate printr-o procedură se încarcă.')
    expect(html).not.toMatch(/Nu apare ca furnizor|Nicio vânzare|Nu a vândut nimic|doar prin achiziții directe|fără vânzări/u)
    // The API serving none now, and a code it lists no awards for: each said as such, never as none.
    awards.read.mockRejectedValue(new CaRecordsOffError())
    const off = render(page({}, { choice: 2025, profile, direct: supplierDirect() }, '9813902', appQueryClient()))
    await vi.waitFor(() => expect(headLine()).toContain('Contractele câștigate printr-o procedură nu pot fi citite acum.'))
    expect(document.body.textContent).not.toMatch(/Nu apare ca furnizor|Nicio vânzare|Nu a vândut nimic|doar prin achiziții directe/u)
    off.unmount()
    awards.read.mockResolvedValue({ kind: 'missing' })
    render(page({}, { choice: 2025, profile, direct: supplierDirect() }))
    await vi.waitFor(() => expect(headLine()).toContain('Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.'))
  })

  it('shows a firm seen only in contract awards (PROC-KPZ4): no direct purchase, its awards, its totals withheld and never zero', async () => {
    const base = supplierProfile()
    const profile = supplierProfile({
      direct: { ...base.direct, count: 0, valued: 0, value: null, clients: 0 },
      directYears: [],
      directClients: { rankedBy: 'value', rows: [] },
      directCounties: [],
      directCategories: [],
      clientYears: [],
      weights: new Map(),
    })
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    reads.awards.mockResolvedValue(listed([notice({ recordId: 'ca-1', title: 'Drum județean' })]))
    render(page({}, { choice: 2025, profile, direct: [] }))
    await vi.waitFor(() => expect(headLine()).toContain('În 2025 a câștigat 16 contracte și acorduri-cadru, 14 în asociere.'))
    await vi.waitFor(() =>
      expect(within(contractsBand()).getByTestId('supplier-award-totals-withheld')).toHaveTextContent('Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor.'),
    )
    expect(contractsBand().textContent).not.toMatch(/\b0\s?lei/u)
    expect(within(contractsBand()).queryByRole('definition')).toBeNull()
    // Each award opens its own page; the list of all is the analysis filtered by the firm, on the page's year.
    await vi.waitFor(() => expect(within(contractsBand()).getByRole('link', { name: 'Drum județean' })).toHaveAttribute('href', '/procurement/contract-awards/ca-1'))
    expect(
      JSON.parse(
        within(contractsBand())
          .getByRole('link', { name: /Toate contractele/u })
          .getAttribute('data-search') ?? '{}',
      ),
    ).toEqual({ tip: 'contracte', perioada: 2025, furnizor: 9813902, dupa: 'inregistrari' })
    // Who buys is told by its contracts; no band of direct sales, nor a way to one.
    expect(document.getElementById('clienti')!.textContent).toContain('Cine cumpără de la firmă')
    for (const id of ['ce', 'cele-mai-mari']) {
      expect(document.getElementById(id)).toBeNull()
      expect(document.querySelector(`a[href="#${id}"]`)).toBeNull()
    }
    expect(reads.categories).not.toHaveBeenCalled()
    // No link to the old contract-award list of a winner is left on the page.
    expect(document.querySelector('a[href*="contract-awards/winners"]')).toBeNull()
    expect(awards.totals).toHaveBeenCalledWith({ cui: '9813902', from: '2025-01-01', to: '2025-12-31' }, expect.anything())
  })

  it('says the money it was awarded, and a framework agreement’s ceiling apart, never added up', async () => {
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    awards.totals.mockResolvedValue({
      kind: 'figures',
      figures: [
        { valueKind: 'awarded', label: { ro: 'Valoare atribuită', en: 'Awarded' }, sumLei: 979_100_000, recordCount: 2 },
        { valueKind: 'framework_ceiling', label: { ro: 'Plafon acord-cadru', en: 'Ceiling' }, sumLei: 5_000_000, recordCount: 1 },
      ],
      explanation: { ro: 'Totalul firmei, fără contractele în asociere.', en: 'x' },
    })
    render(page())
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('979,1'))
    expect(contractsBand().textContent).toContain('Suma a 2 contracte: valoarea atribuită, nu banii plătiți.')
    expect(contractsBand().textContent).toContain('plafonul lui: o limită, care nu se adună la contracte')
    expect(contractsBand().textContent).not.toContain('984')
  })

  it('says a joint win with the whole contract’s amount and leaves it out of the notice’s sum', async () => {
    reads.awards.mockResolvedValue(
      listed([notice({ recordId: 'x:ca:1:1', amountLei: '1000000' }), notice({ recordId: 'x:ca:1:2', amountLei: '9000000', winnerCount: 3, flags: ['joint_win'] })]),
    )
    render(page())
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Orașul Otopeni'))
    expect(contractsBand().textContent).toMatch(/1,0\smil\.\slei/u)
    expect(contractsBand().textContent).not.toMatch(/10,0\smil/u)
    // The sum's own number of contracts stands beside the notice's.
    expect(contractsBand().textContent).toContain('valoarea unuia din 2 contracte')
    fireEvent.click(within(contractsBand()).getByRole('button', { name: /2 contracte/u }))
    expect(contractsBand().textContent).toContain('toată asocierea')
  })

  describe('the awards past the first page (owner, 1 December 2026)', () => {
    const firstPage = (pastFirstPage?: 'held' | 'refused') => ({
      kind: 'found',
      awards: supplierAwards({ ...consortiumContracts(), count: 80, scanned: 50, complete: false }, pastFirstPage ? { pastFirstPage } : {}),
    })

    const partners = () => within(contractsBand()).getByRole('heading', { name: 'Cu cine câștigă în asociere' }).parentElement!

    it('reads a reader not signed in the first page only, and says the way to sign in under the partners, whom it opens', async () => {
      auth.value = ANONYMOUS
      awards.read.mockResolvedValue(firstPage('held'))
      reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
      render(page())
      await vi.waitFor(() => expect(within(partners()).getByRole('button', { name: 'Autentifică-te pentru a vedea mai mult' })).toBeInTheDocument())
      expect(awards.read.mock.calls[0]?.[2]).toEqual({ laterPages: false })
      // The list gets no longer by signing in: nothing under it says so, and its way on is the analysis.
      expect(await within(contractsBand()).findByRole('link', { name: 'Drum județean' })).toBeInTheDocument()
      expect(within(contractsBand()).getAllByTestId('sign-in-to-see-more')).toHaveLength(1)
      expect(within(contractsBand()).getByRole('link', { name: /Toate contractele din 2025/u })).toBeInTheDocument()
    })

    it('offers no sign-in where the awards read were all won alone: there is no partner for it to open', async () => {
      auth.value = ANONYMOUS
      awards.read.mockResolvedValue({
        kind: 'found',
        awards: supplierAwards({ ...consortiumContracts(), count: 80, scanned: 50, complete: false, together: 0, partners: [] }, { pastFirstPage: 'held' }),
      })
      reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
      render(page())
      expect(await within(contractsBand()).findByRole('link', { name: 'Drum județean' })).toBeInTheDocument()
      expect(within(contractsBand()).queryByRole('heading', { name: 'Cu cine câștigă în asociere' })).toBeNull()
      expect(within(contractsBand()).queryByTestId('sign-in-to-see-more')).toBeNull()
    })

    it('reads a signed-in reader past the first page, and offers no sign-in', async () => {
      awards.read.mockResolvedValue(firstPage())
      reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
      render(page())
      const largest = contractsBand()
      await vi.waitFor(() => expect(within(largest).getByRole('link', { name: 'Drum județean' })).toBeInTheDocument())
      expect(awards.read.mock.calls[0]?.[2]).toEqual({ laterPages: true })
      expect(within(largest).queryByTestId('sign-in-to-see-more')).toBeNull()
    })

    it('offers a signed-in reader whose later page the API refused the sign-in again, the first page standing', async () => {
      awards.read.mockResolvedValue(firstPage('refused'))
      reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
      render(page())
      await vi.waitFor(() => expect(within(partners()).getByRole('button', { name: 'Autentifică-te din nou pentru a vedea mai mult' })).toBeInTheDocument())
      expect(await within(contractsBand()).findByRole('link', { name: 'Drum județean' })).toBeInTheDocument()
    })
  })

  it('makes a year from the chart the page’s, the year in progress included, and writes it out', () => {
    render(page({}, { choice: 2025, profile: supplierProfile({ directYears: [...supplierProfile().directYears, { year: 2026, value: 1_000_000, count: 3 }] }) }))
    fireEvent.click(screen.getByRole('button', { name: /^2019,/ }))
    expect(lastSearch()).toEqual({ year: 2019 })
    // The last twelve months are the default now: a complete year picked is written too.
    fireEvent.click(screen.getByRole('button', { name: /^2025,/ }))
    expect(lastSearch({ year: 2019 })).toEqual({ year: 2025 })
    fireEvent.click(screen.getByRole('button', { name: /^2026,/ }))
    expect(lastSearch()).toEqual({ year: 2026 })
  })

  it('lists the last twelve months first in the head’s list, then the years; a year with no sale says so', async () => {
    render(page())
    await vi.waitFor(() => expect(headLine()).toContain('a câștigat 1 contract sau acord-cadru'))
    const select = screen.getByRole('combobox', { name: 'Perioada' })
    fireEvent.keyDown(select, { key: 'ArrowDown' })
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent?.slice(0, 4))).toEqual(['Ulti', '2026', '2025', '2024', '2023', '2022', '2021', '2020', '2019', '2018'])
    expect(options[1]).toHaveTextContent('incomplet')
    expect(options[2]).toHaveTextContent(/mil\. lei · 1 contract sau acord-cadru/)
    expect(options[4]).toHaveTextContent('fără vânzări')
    // 2020: no direct purchase, and its contract awards not counted (before the floor): never „no sales".
    expect(options[7]).toHaveTextContent('fără achiziții directe')
    expect(options[7]).not.toHaveTextContent('fără vânzări')
    fireEvent.click(options[1]!)
    expect(lastSearch()).toEqual({ year: 2026 })
  })

  it('shows the last twelve months in their own words, and counts past a hundred institutions as a floor', () => {
    const profile = supplierProfile({ period: recentPeriod('2026-05'), direct: { count: 1_496, valued: 1_496, value: 55_700_000, clients: 100, clientsAtLeast: true } })
    render(page({}, { choice: 'recent', profile, direct: supplierDirect() }))
    expect(screen.getByRole('combobox', { name: 'Perioada' })).toHaveTextContent('Ultimele 12 luni')
    expect(headLine()).toMatch(/În ultimele 12 luni \(iunie 2025 – mai 2026\) a vândut direct de 55,7\smil\.\slei, fără TVA, la peste 100 de instituții/)
    // A floor is no figure.
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).queryByText('Instituții cliente')).toBeNull()
    // A client opens on the same period: the last twelve months, its default.
    const client = within(document.getElementById('clienti')!).getAllByRole('link')[0]!
    expect(JSON.parse(client.getAttribute('data-search') ?? '{}')).toEqual({})
  })

  it('writes a band’s choice to the URL, and leaves its default out', async () => {
    render(page())
    const radio = await vi.waitFor(() => within(contractsBand()).getByRole('radio', { name: 'Cele mai mari' }))
    fireEvent.click(radio)
    expect(lastSearch({ year: 2025 })).toEqual({ year: 2025, ordine: 'valoare' })
    fireEvent.click(within(contractsBand()).getByRole('radio', { name: 'Cele mai noi' }))
    expect(lastSearch({ ordine: 'valoare' })).toEqual({})
  })

  it('tells who buys by the contracts only where no direct purchase is counted, and links no person’s code', async () => {
    const base = supplierProfile()
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    // Direct purchases counted, their ranking not given: said as that, never replaced by the contracts' institutions.
    const ungiven = render(page({}, { choice: 2025, profile: supplierProfile({ directClients: { rankedBy: 'value', rows: [] } }) }))
    const who = () => document.getElementById('clienti')!
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Cel mai des'))
    expect(who().textContent).toContain('Cine cumpără direct de la firmă')
    expect(who().textContent).toContain('Instituțiile care au cumpărat direct în 2025 nu sunt listate.')
    ungiven.unmount()
    // None this year, some in the years before: the heading is the general one, over the contracts' institutions.
    render(
      page(
        {},
        { choice: 2025, profile: supplierProfile({ direct: { ...base.direct, count: 0, valued: 0, value: null, clients: 0 }, directClients: { rankedBy: 'value', rows: [] } }) },
      ),
    )
    await vi.waitFor(() => expect(within(who()).getByRole('heading', { level: 2 })).toHaveTextContent(/^Cine cumpără de la firmă/u))
  })

  it('prints and links no person’s code among the years’ buyers', () => {
    // A code that cannot be a person's (month 99), standing in for one.
    const person = '1809901221140'
    const base = supplierProfile()
    const profile = supplierProfile({ clientYears: [{ ...base.clientYears[0]!, cui: person }, ...base.clientYears] })
    render(page({}, { choice: 2025, profile, direct: supplierDirect() }))
    const matrix = within(document.getElementById('clienti')!).getByRole('table')
    expect(matrix.textContent).not.toContain(person)
    expect(matrix.innerHTML).not.toContain(person)
    expect(matrix.textContent).toContain('Cumpărător nepublicat')
  })

  it('offers a failed count by procedure again, and leaves the contracts standing', async () => {
    procedures.read.mockRejectedValue(new Error('down'))
    reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
    render(page({}, INITIAL, '9813902', appQueryClient()))
    expect(await within(contractsBand()).findByRole('link', { name: 'Drum județean' })).toBeInTheDocument()
    const again = await within(contractsBand()).findByRole('button', { name: 'Încearcă din nou' })
    procedures.read.mockResolvedValue({ served: true, rows: [{ key: 'Licitatie deschisa', count: 3 }], unlisted: 0, total: 3 })
    fireEvent.click(again)
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Cum au fost alese firmele, 3 contracte'))
  })

  it('says none of a year whose contracts were read and are none', async () => {
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(supplierContracts({ count: 0, clients: [], buyers: 0 })) })
    reads.awards.mockResolvedValue(listed([]))
    render(page({}, { choice: 2025, profile: supplierProfile(), direct: supplierDirect() }))
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Niciun contract atribuit în 2025.'))
  })

  it('shows its sales by category whole, and says nothing of who bought them', async () => {
    const construction = { division: '45', name: { ro: 'Lucrări de construcții', en: 'Construction work' }, value: 1000, count: 4, parties: null }
    reads.categories.mockResolvedValue({ rows: [construction], other: null })
    render(page())
    const what = document.getElementById('ce')!
    await vi.waitFor(() => expect(what.textContent).toContain('Lucrări de construcții'))
    expect(reads.categories.mock.calls[0]?.slice(0, 2)).toEqual(['firm', '9813902'])
    expect(what.textContent).toContain('4 achiziții directe')
    expect(what.querySelector('ol a')).toBeNull()
    expect(what.textContent).not.toMatch(/ceilalți|celelalte/u)
  })

  it('never says no sale since 2018 while a year of its contracts is not counted', async () => {
    const base = supplierProfile()
    const profile = supplierProfile({
      period: yearPeriod(2019),
      direct: { ...base.direct, count: 0, valued: 0, value: null, clients: 0 },
      directYears: [],
      directMonths: [],
      directClients: { rankedBy: 'value', rows: [] },
      clientYears: [],
    })
    // Its one contract is of 2019, a year the chart does not count and the first published day cuts.
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(supplierContracts({ count: 1 }), { clipped: true, years: [{ year: 2025, value: null, count: 0 }] }) })
    render(page({ year: 2019 }, { choice: 2019, profile, direct: [] }))
    await vi.waitFor(() => expect(document.getElementById('vanzari')!.textContent).toContain('Nicio achiziție directă din 2018 încoace.'))
    expect(document.getElementById('vanzari')!.textContent).not.toContain('Nicio vânzare către stat')
  })

  it('counts the page’s own year on the chart, though it is not one of the years the chart asks for', async () => {
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(supplierContracts({ count: 50 })) })
    const column = (year: number) => screen.getByRole('button', { name: new RegExp(`^${year},`, 'u') })
    const whole = render(page({ year: 2019 }, { choice: 2019, profile: supplierProfile({ period: yearPeriod(2019) }), direct: supplierDirect() }))
    await vi.waitFor(() => expect(column(2019)).toHaveAccessibleName(/50 de contracte și acorduri-cadru$/u))
    // The period menu says the same number for that year, not that it had none.
    fireEvent.click(screen.getByRole('combobox', { name: /Perioada/u }))
    expect(screen.getAllByRole('option').find((option) => option.textContent?.startsWith('2019'))?.textContent).toContain('50 de contracte și acorduri-cadru')
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    // Another year not asked for stays unknown, in the decided words.
    expect(column(2018)).toHaveAccessibleName(/numărul contractelor nu e afișat aici$|contracte nepublicate/u)
    whole.unmount()
    // Counted from the first published day only: a part of the year is not the year's number.
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(supplierContracts({ count: 50 }), { clipped: true }) })
    render(page({ year: 2019 }, { choice: 2019, profile: supplierProfile({ period: yearPeriod(2019) }), direct: supplierDirect() }))
    await vi.waitFor(() => expect(headLine()).toContain('50 de contracte și acorduri-cadru'))
    expect(column(2019)).not.toHaveAccessibleName(/50 de contracte/u)
  })

  it('draws no typical year for a firm that sells a handful of times a year', () => {
    render(page())
    expect(document.getElementById('vanzari')!.textContent).toContain('8,4')
    expect(document.getElementById('vanzari')!.textContent).not.toContain('Anul obișnuit')
  })

  it('names what its number of awards holds on the chart too: contracts and framework agreements', async () => {
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    render(page())
    const sales = document.getElementById('vanzari')!
    await vi.waitFor(() => expect(within(sales).getByRole('button', { name: /^2025,/u })).toHaveAccessibleName(/, 16 contracte și acorduri-cadru$/u))
    expect(sales.textContent).toContain('Contracte și acorduri-cadru câștigate, număr')
    expect(within(sales).getByRole('columnheader', { name: 'Contracte și acorduri-cadru' })).toBeInTheDocument()
  })

  it('offers its awards again when their read failed, and asks nothing more about the firm meanwhile', async () => {
    awards.read.mockRejectedValue(new Error('down'))
    render(page({}, INITIAL, '9813902', appQueryClient()))
    const again = await within(contractsBand()).findByRole('button', { name: 'Încearcă din nou' })
    expect(reads.awards).not.toHaveBeenCalled()
    expect(reads.marks).not.toHaveBeenCalled()
    expect(awards.totals).not.toHaveBeenCalled()
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards() })
    reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
    fireEvent.click(again)
    expect(await within(contractsBand()).findByRole('link', { name: 'Drum județean' })).toBeInTheDocument()
  })

  it('offers no second try where asking again cannot help: the API lists no awards now, or the year’s end is not known', async () => {
    awards.read.mockRejectedValue(new CaRecordsOffError())
    const off = render(page({}, INITIAL, '9813902', appQueryClient()))
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Contractele câștigate printr-o procedură nu pot fi citite acum.'))
    expect(within(contractsBand()).queryByRole('button', { name: 'Încearcă din nou' })).toBeNull()
    off.unmount()
    awards.read.mockReset()
    render(page({ year: 2026 }, { choice: 2026, profile: supplierProfile({ period: yearPeriod(2026), cutoff: { direct: null, contract: null } }), direct: supplierDirect() }))
    await vi.waitFor(() => expect(contractsBand().textContent).toContain('Contractele câștigate printr-o procedură nu pot fi citite acum.'))
    expect(within(contractsBand()).queryByRole('button', { name: 'Încearcă din nou' })).toBeNull()
    expect(awards.read).not.toHaveBeenCalled()
  })

  it('says how recent the year in progress is, and compares it with nothing', () => {
    const html = renderToStaticMarkup(
      page(
        { year: 2026 },
        {
          choice: 2026,
          profile: supplierProfile({
            period: yearPeriod(2026, '2026-05'),
            directPrev: null,
            directYears: [...supplierProfile().directYears, { year: 2026, value: 1_000_000, count: 3 }],
          }),
        },
      ),
    )
    expect(html).toContain('Date actualizate până la 31 mai 2026')
    // Under the sales by year, with its last month.
    expect(html).toContain('2026: an incomplet, până în iunie 2026')
    expect(html).not.toContain('față de')
    // A client's page opens on the same year.
    expect(html).toContain('data-search="{&quot;year&quot;:2026}"')
  })

  it('says a year with no sale, and names a supplier with no company profile by its records, saying only that none is available', async () => {
    const none = { count: 0, valued: 0, value: null, clients: 0, clientsAtLeast: false }
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(supplierContracts({ count: 0, clients: [], buyers: 0 })) })
    const empty = render(page({}, { choice: 2025, profile: supplierProfile({ direct: none }) }))
    await vi.waitFor(() => expect(document.body.textContent).toContain('Nicio vânzare către stat în 2025'))
    empty.unmount()
    const unprofiled = renderToStaticMarkup(
      page({}, { choice: 2024, profile: supplierProfile({ cui: '103029862', period: yearPeriod(2024), registry: null, name: 'Hydrostroy AD' }) }, '103029862'),
    )
    expect(unprofiled).toContain('Hydrostroy AD')
    expect(unprofiled).toContain(NO_COMPANY_PROFILE)
    expect(unprofiled).not.toMatch(/nu are fișă în registrul comerțului|firmă străină/u)
    expect(unprofiled).not.toContain('href="/companies/103029862"')
    // A registry that could not be read says nothing of the firm, not even that no profile is available.
    render(page({}, { choice: 2025, profile: supplierProfile({ registry: null, registryFailed: true, partial: true }) }))
    expect(headLine()).toMatch(/^În 2025 a vândut direct/)
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    expect(screen.getByRole('link', { name: 'Profilul firmei' }).getAttribute('href')).toBe('/companies/9813902')
  })

  it('gives the firm’s size only from figures its statement’s check admits, as the firm’s own page does', () => {
    const registry = supplierProfile().registry!
    const [statement] = registry.financials
    const withStatus = (status: 'reported' | 'held_profile') => ({
      ...registry,
      financials: [{ ...statement!, qualification: { ...statement!.qualification, statuses: { ...statement!.qualification.statuses!, turnover: status, employees: status } } }],
    })
    const admitted = renderToStaticMarkup(page({}, { choice: 2025, profile: supplierProfile({ registry: withStatus('reported') }) }))
    expect(admitted).toContain('Angajați, 2025')
    expect(admitted).toContain('Cifra de afaceri, 2025')
    const held = renderToStaticMarkup(page({}, { choice: 2025, profile: supplierProfile({ registry: withStatus('held_profile') }) }))
    expect(held).toContain('Profilul firmei')
    expect(held).not.toContain('Angajați')
    expect(held).not.toContain('Cifra de afaceri')
  })

  it('says of a domestic public NGO with no company profile only that none is available — no register absence, no nationality', async () => {
    // Synthetic: a public NGO of the platform (CUI 9900007, the companies reader's own NGO test key) selling to the
    // state. The companies API answers `company: null` for it: it is no public company of the directory, whatever
    // the trade register holds — so the null proves neither absence from the register nor a foreign firm.
    const ngo = supplierProfile({ cui: '9900007', name: 'Asociația Exemplu pentru Comunitate', registry: null, registryFailed: false })
    render(page({}, { choice: 2025, profile: ngo, direct: supplierDirect() }, '9900007'))
    await pinned()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Asociația Exemplu pentru Comunitate')
    expect(headLine()).toMatch(/^Profilul de companie nu este disponibil pentru acest furnizor\. În 2025 a vândut direct/u)
    expect(document.body.textContent).not.toMatch(/nu are fișă în registrul comerțului|firmă străină|străin/u)
    // Its sales to the state and the ways into them stand; there is no company page to open.
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Toate achizițiile directe/u }).length).toBeGreaterThan(0)
    await vi.waitFor(() => expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Contracte și acorduri-cadru')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Profilul firmei' })).toBeNull()
  })

  it('links the head’s figures and its rows into the analysis, each on its own question', async () => {
    render(page())
    await vi.waitFor(() => expect(headLine()).toContain('a câștigat 1 contract sau acord-cadru'))
    expect(analyticsLinks('head-direct')).toEqual([{ perioada: 2025, furnizor: 9813902, dupa: 'inregistrari' }])
    expect(analyticsLinks('head-buyers')).toEqual([{ perioada: 2025, furnizor: 9813902 }])
    expect(analyticsLinks('head-contracts')).toEqual([{ tip: 'contracte', perioada: 2025, furnizor: 9813902, dupa: 'inregistrari' }])
    // The largest client: what that institution bought from the firm.
    expect(analyticsLinks('head-buyer')).toEqual([{ perioada: 2025, cumparator: 4364446, furnizor: 9813902, dupa: 'inregistrari' }])
    expect(analyticsLinks('band-clients')).toEqual([{ perioada: 2025, furnizor: 9813902 }])
    // Every list of the firm's records, every year, per population.
    expect(analyticsLinks('head-all-contracts')[0]).toMatchObject({ tip: 'contracte', furnizor: 9813902, dupa: 'inregistrari' })
    expect(analyticsLinks('head-all-frameworks')[0]).toMatchObject({ tip: 'acorduri', furnizor: 9813902, dupa: 'inregistrari' })
    // Each link says where it leads.
    expect(document.querySelector('a[data-analytics-link="head-direct"]')?.getAttribute('title')).toBe('achizițiile directe de la firmă din perioadă, în analiză')
  })

  it('says that the largest client’s share is of the direct sales', () => {
    render(page())
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent('Vânzări directe la primul clientOrasul Otopeni61')
  })

  it('leads from the head’s category to the firms that sell the same when it is one CPV code, and leaves it plain words otherwise', async () => {
    const base = supplierProfile()
    const [first] = base.directCategories
    // Several codes: no question of the analysis is exactly it, and no row of the page's own band is named so.
    const several = render(page())
    expect(headLine()).toContain('Vinde direct mai ales drumuri, poduri și autostrăzi (38% din bani)')
    const lead = () => screen.getByRole('heading', { level: 1 }).nextElementSibling!
    expect(within(lead() as HTMLElement).queryByText('drumuri, poduri și autostrăzi')).toBeNull()
    expect(lead().querySelector('a[href^="#"]')).toBeNull()
    several.unmount()
    const design = READER_CATEGORIES.find((category) => category.key === 'proiectare')!
    render(page({}, { ...INITIAL, profile: supplierProfile({ directCategories: [{ ...first!, category: design }] }) }))
    expect(analyticsLinks('head-category')).toEqual([{ perioada: 2025, cpv: 71, dupa: 'firma' }])
  })

  it('makes an institution’s lei the way to what it bought from the firm, only where its name is a link and the list is in lei', async () => {
    const list = () => within(document.getElementById('clienti')!).getByRole('list', { name: /Instituțiile care au cumpărat/u })
    const base = supplierProfile()
    // The second institution has no name on the site: its code, with no link of either kind.
    const names = new Map([...base.names].filter(([code]) => code !== '4420465'))
    const view = render(page({}, { ...INITIAL, profile: supplierProfile({ names }) }))
    await pinned()
    const [named, unnamed] = [...list().querySelectorAll('li')]
    const amount = within(named!).getByRole('link', { name: /^3,0\smil\.\slei\s*\(ce a cumpărat Orasul Otopeni direct de la Costalex Construct SRL în perioadă, în analiză\)$/u })
    expect(JSON.parse(amount.getAttribute('data-search') ?? '{}')).toEqual({ perioada: 2025, cumparator: 4364446, furnizor: 9813902, dupa: 'inregistrari' })
    expect(unnamed!.querySelector('a')).toBeNull()
    expect(unnamed).toHaveTextContent(/704\.950\slei$/u)
    view.unmount()
    // By its contracts, a number the caption names: no amount to open.
    awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
    const none = { ...base.direct, count: 0, valued: 0, value: null, clients: 0 }
    render(page({}, { choice: 2025, profile: supplierProfile({ direct: none, directClients: { rankedBy: 'value', rows: [] } }) }))
    await vi.waitFor(() => expect(list().querySelector('li')).toHaveTextContent(/Bacău SA69%11$/u))
    expect(list().querySelector('[data-analytics-link]')).toBeNull()
    // Direct purchases with no value are ranked by number too, and say what they are.
    cleanup()
    const rows = base.directClients.rows.map((row) => ({ ...row, value: null }))
    render(page({}, { ...INITIAL, profile: supplierProfile({ directClients: { rankedBy: 'count', rows } }) }))
    expect(list().querySelector('li')).toHaveTextContent(/6 achiziții directe$/u)
    expect(list().querySelector('[data-analytics-link]')).toBeNull()
  })

  it('says the year of the largest purchases when the period spans two', () => {
    render(page({}, { choice: 'recent', profile: supplierProfile({ period: recentPeriod('2026-05') }), direct: supplierDirect() }))
    expect(document.getElementById('cele-mai-mari')).toHaveTextContent(/16 dec\. 2025/u)
  })

  describe('in the page’s language', () => {
    it('leaves no way out of the English page that drops the language', async () => {
      address.locale = 'en'
      render(page())
      await pinned()
      const internal = [...document.querySelectorAll('a[href^="/"]')]
      expect(internal.length).toBeGreaterThan(20)
      expect(internal.filter((link) => !link.getAttribute('data-search')?.includes('"lang":"en"')).map((link) => link.getAttribute('href'))).toEqual([])
    })

    /** The searches written by the links a selector finds, once each. */
    const searchesOf = (selector: string) => [...new Set([...document.querySelectorAll(selector)].map((link) => link.getAttribute('data-search')))]

    /** The page's own links that lose the language; the ones into the analysis are all one part's (`AnalyticsLink`). */
    const bare = () =>
      [...document.querySelectorAll('a[href^="/"]:not([data-analytics-link])')]
        .filter((link) => !link.getAttribute('data-search')?.includes('"lang":"en"'))
        .map((link) => link.getAttribute('href'))

    it('loses it on no way out of the English page, the way back included', async () => {
      address.locale = 'en'
      awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
      reads.awards.mockResolvedValue(listed([notice({ title: 'Drum județean' })]))
      reads.marks.mockResolvedValue({ total: 5, rows: Array.from({ length: 5 }, (_, index) => ({ id: `x:ca:9:${index}`, day: '2025-03-04', title: null, amount: 1000 })) })
      render(page())
      await pinned()
      await screen.findByRole('link', { name: 'Drum județean' })
      await vi.waitFor(() => expect(document.querySelector('a[href="/procurement/contract-awards/x:ca:9:0"]')).not.toBeNull())
      expect(document.querySelector('a[href="/procurement"]')).not.toBeNull()
      expect(bare()).toEqual([])
    })

    it('keeps an English reader in English on the company, the institutions and the partners, with the page’s year and nothing else', async () => {
      address.locale = 'en'
      awards.read.mockResolvedValue({ kind: 'found', awards: supplierAwards(consortiumContracts()) })
      render(page({ timp: 'luni' }))
      await pinned()
      await vi.waitFor(() => expect(document.querySelector('#contracte a[href="/procurement/suppliers/15993042"]')).not.toBeNull())
      expect(searchesOf('#contracte a[href="/procurement/suppliers/15993042"]')).toEqual(['{"year":2025,"lang":"en"}'])
      // The head's and the firm's band.
      expect(document.querySelectorAll('a[href="/companies/9813902"]')).toHaveLength(2)
      expect(searchesOf('a[href="/companies/9813902"]')).toEqual(['{"lang":"en"}'])
      expect(searchesOf('#clienti ol a[href^="/procurement/institutions/"]')).toEqual(['{"year":2025,"lang":"en"}'])
      expect(searchesOf('#clienti table a[href^="/procurement/institutions/"]')).toEqual(['{"lang":"en"}'])
    })

    it('leads to the largest direct purchases in it, with the language alone', async () => {
      const largest = '#cele-mai-mari a[href^="/procurement/direct-acquisitions/"]'
      const romanian = render(page({ timp: 'luni' }))
      await pinned()
      expect(searchesOf(largest)).toEqual(['{}'])
      romanian.unmount()
      address.locale = 'en'
      render(page({ timp: 'luni' }))
      await pinned()
      expect(searchesOf(largest)).toEqual(['{"lang":"en"}'])
    })

    it('keeps it on the ways out of a year, and of a code, with no sale', async () => {
      address.locale = 'en'
      const none = { count: 0, valued: 0, value: null, clients: 0, clientsAtLeast: false }
      const noContracts = supplierAwards(supplierContracts({ count: 0, clients: [], buyers: 0 }))
      awards.read.mockResolvedValue({ kind: 'found', awards: noContracts })
      const year = render(page({}, { choice: 2025, profile: supplierProfile({ direct: none }) }))
      expect(await screen.findByRole('link', { name: 'Vezi 2024' })).toHaveAttribute('data-search', '{"year":2024,"lang":"en"}')
      year.unmount()
      awards.read.mockResolvedValue({ kind: 'found', awards: { ...noContracts, years: [] } })
      render(page({}, { choice: 2025, profile: supplierProfile({ direct: none, directYears: [] }) }))
      expect(await screen.findByRole('link', { name: 'Vezi-l ca cumpărător' })).toHaveAttribute('data-search', '{"lang":"en"}')
    })

    it('writes no language on a Romanian page', async () => {
      render(page())
      await pinned()
      expect(searchesOf('a[href="/companies/9813902"]')).toEqual(['{}'])
      expect(searchesOf('#clienti ol a[href^="/procurement/institutions/"]')).toEqual(['{"year":2025}'])
      expect(searchesOf('#clienti table a[href^="/procurement/institutions/"]')).toEqual(['{}'])
    })

    it('links no company for a withheld code in English either (D6)', async () => {
      address.locale = 'en'
      registry.company.mockResolvedValue(supplierProfile().registry)
      render(page({}, { choice: 2025, profile: supplierProfile({ withheld: true }), direct: supplierDirect() }))
      await pinned()
      expect(document.querySelector('a[href^="/companies/"]')).toBeNull()
      expect(document.body.textContent).not.toContain('Costalex')
    })
  })

  it('names a code the API answered as withheld by nothing, and writes no address with it', async () => {
    // The seed still carries the registry's record of the code, and the company page's own read answers for it too.
    registry.company.mockResolvedValue(supplierProfile().registry)
    render(page({}, { choice: 2025, profile: supplierProfile({ withheld: true }), direct: supplierDirect() }))
    await pinned()
    await vi.waitFor(() => expect(headLine()).not.toContain('se încarcă'))
    // The heading is the code; the head says no company profile is shown, and nothing of the registry's.
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^9813902$/)
    expect(headLine()).toMatch(new RegExp(`^${NO_COMPANY_PROFILE}`, 'u'))
    expect(document.body.textContent).not.toContain('Costalex')
    expect(screen.queryByText('Insolvență')).toBeNull()
    expect(document.title).not.toContain('Costalex')
    // Every link: none to the company profile, none into the analysis, none carrying the code as a supplier.
    const links = [...document.querySelectorAll('a')]
    expect(links.filter((link) => (link.getAttribute('href') ?? '').startsWith('/companies/'))).toHaveLength(0)
    expect(links.filter((link) => (link.getAttribute('href') ?? '').startsWith('/procurement/analytics'))).toHaveLength(0)
    expect(links.filter((link) => link.hasAttribute('data-analytics-link'))).toHaveLength(0)
    expect(links.filter((link) => /furnizor|9813902/u.test(`${link.getAttribute('href') ?? ''} ${link.getAttribute('data-search') ?? ''}`))).toHaveLength(0)
    // Nothing more is asked about it: not its awards' procedures, their list or their money, nor its sales by category.
    expect(procedures.read).not.toHaveBeenCalled()
    expect(reads.awards).not.toHaveBeenCalled()
    expect(reads.marks).not.toHaveBeenCalled()
    expect(reads.categories).not.toHaveBeenCalled()
    expect(awards.read).not.toHaveBeenCalled()
    expect(awards.totals).not.toHaveBeenCalled()
    expect(document.getElementById('ce')).toBeNull()
    // Said as any code with no awards listed, in the head, the figures and the band alike.
    expect(headLine()).toContain('Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.')
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).queryByText('Contracte și acorduri-cadru')).toBeNull()
    expect(contractsBand().textContent).toContain('Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.')
  })

  it('sends a withheld code in no further read when the server’s answer came incomplete', async () => {
    const api = await import('../../api/procurement-supplier-api')
    vi.mocked(api.fetchProcurementSupplier).mockClear()
    vi.mocked(api.fetchProcurementSupplierDirect).mockClear()
    // Neither the profile's second read nor the largest purchases the server could not send.
    render(page({}, { choice: 2025, profile: supplierProfile({ withheld: true, partial: true }), direct: undefined }))
    await vi.waitFor(() => expect(document.getElementById('contracte')).not.toBeNull())
    expect(vi.mocked(api.fetchProcurementSupplier)).not.toHaveBeenCalled()
    expect(vi.mocked(api.fetchProcurementSupplierDirect)).not.toHaveBeenCalled()
    expect(awards.read).not.toHaveBeenCalled()
  })

  it('names no firm from the registry before the profile says the code is not withheld', async () => {
    // A client-side navigation: no seed, the profile on its way, the registry already answering.
    registry.company.mockResolvedValue(supplierProfile().registry)
    render(page({}, { choice: 2025 }))
    await pinned()
    await act(async () => {})
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(document.body.textContent).not.toContain('Costalex')
    expect(screen.getByText('9813902')).toBeInTheDocument()
  })

  it('keeps the name the server read in the tab while the browser reads the figures', async () => {
    render(page({}, { choice: 2025, named: { name: 'Costalex Construct SRL', soldDirectly: true } }))
    await pinned()
    expect(document.title).toContain('Costalex Construct SRL')
  })

  it('reads a partial seed again on mount, and a whole one not', async () => {
    const read = vi.mocked(fetchProcurementSupplier)
    read.mockClear()
    const whole = render(page())
    await pinned()
    expect(read).not.toHaveBeenCalled()
    whole.unmount()
    render(page({}, { choice: 2025, profile: supplierProfile({ partial: true }), direct: supplierDirect() }))
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(1))
    expect(read).toHaveBeenCalledWith('9813902', 2025, expect.anything())
  })

  it('prints one figure where two would run into each other on a narrow screen: the picked year’s, not its neighbour’s', () => {
    const figure = (name: RegExp) => within(within(document.getElementById('vanzari')!).getByRole('button', { name })).getByText(/mil\./u)
    // 2019 is the largest year and stands far from the picked 2025: both figures are printed.
    const far = render(page())
    expect(figure(/^2019,/)).not.toHaveClass('hidden')
    expect(figure(/^2025,/)).not.toHaveClass('hidden')
    expect(figure(/^2024,/)).toHaveClass('hidden', 'sm:block')
    far.unmount()
    // The largest year beside the picked one: only the picked year's figure under `sm`.
    const directYears = [
      { year: 2019, value: 1_400_000, count: 30 },
      { year: 2024, value: 875_900_000, count: 12 },
      { year: 2025, value: 4_835_000, count: 11 },
    ]
    render(page({}, { choice: 2025, profile: supplierProfile({ directYears }), direct: supplierDirect() }))
    expect(figure(/^2024,/)).toHaveClass('hidden', 'sm:block')
    expect(figure(/^2025,/)).not.toHaveClass('hidden')
  })

  it('counts the awards by procedure beside awards that were read, and says the awards’ state otherwise', async () => {
    procedures.read.mockResolvedValue({
      served: true,
      rows: [
        { key: 'Licitatie deschisa', count: 3 },
        { key: 'Negociere fara publicare prealabila', count: 1 },
      ],
      unlisted: 0,
      total: 4,
    })
    const read = render(page())
    const how = () => contractsBand()
    await vi.waitFor(() => expect(how().textContent).toContain('Cum au fost alese firmele, 4 contracte'))
    expect(procedures.read).toHaveBeenCalledWith('9813902', expect.objectContaining({ year: 2025 }), expect.anything())
    read.unmount()
    // A code whose awards are not listed: no count beside „no contracts listed".
    awards.read.mockResolvedValue({ kind: 'missing' })
    render(page())
    await vi.waitFor(() => expect(how().textContent).toContain('Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.'))
    expect(how().textContent).not.toContain('Cum au fost alese')
  })

  it('shows the months and the firm’s typical year when the address asks, and writes the view to the URL', async () => {
    render(page({ timp: 'luni' }))
    const sales = document.getElementById('vanzari')!
    expect(within(sales).getByRole('table', { name: /pe ani și luni/u })).toBeInTheDocument()
    // December holds most of each complete year in the fixture.
    expect(sales.textContent).toContain('Luna cea mai mare: decembrie')
    fireEvent.click(within(sales).getByRole('radio', { name: 'Pe ani' }))
    expect(lastSearch({ timp: 'luni' })).toEqual({})
  })

  it('says a mark’s figures in a tooltip: on keyboard focus, on hover and on a tap, which a tap elsewhere dismisses', async () => {
    // A firm that sells often enough to have a typical year.
    const often = supplierProfile().directMonths.map((point) => ({ ...point, count: (point.count ?? 0) * 2 }))
    render(page({}, { ...INITIAL, profile: supplierProfile({ directMonths: often }) }))
    const sales = document.getElementById('vanzari')!
    const tip = () => screen.queryByRole('tooltip')?.textContent ?? null
    // A year's column: both series, the year first. Its click still chooses the year, and the tooltip stays.
    const year = within(sales).getByRole('button', { name: /^2019,/ })
    expect(tip()).toBeNull()
    act(() => year.focus())
    expect(tip()).toMatch(/^2019/)
    expect(tip()).toMatch(/8,4\smil\.\slei · 30\sde\sachiziții\sdirecte/u)
    fireEvent.click(year)
    expect(lastSearch()).toEqual({ year: 2019 })
    expect(tip()).toMatch(/^2019/)
    act(() => year.blur())
    expect(tip()).toBeNull()
    // A pointer over a month of the typical year, and off it.
    const december = within(sales).getByRole('button', { name: /^decembrie: \d+% din an$/u })
    const march = within(sales).getByRole('button', { name: /^martie: \d+% din an$/u })
    fireEvent.pointerMove(december, { pointerType: 'mouse' })
    expect(tip()).toMatch(/% din andecembrie$/u)
    fireEvent.pointerLeave(december, { pointerType: 'mouse' })
    expect(tip()).toBeNull()
    // A finger has no hover: its tap opens the tooltip, which stays while the page moves under it (a scroll closes a
    // hovered one), goes to the next mark tapped, and closes at a tap elsewhere.
    const tap = (element: Element) => {
      fireEvent.pointerDown(element, { pointerType: 'touch' })
      fireEvent.pointerUp(element, { pointerType: 'touch' })
      fireEvent.click(element)
    }
    tap(december)
    expect(tip()).toMatch(/% din andecembrie$/u)
    fireEvent.scroll(document)
    expect(tip()).toMatch(/% din andecembrie$/u)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    tap(march)
    expect(tip()).toMatch(/% din anmartie$/u)
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    tap(screen.getByRole('heading', { level: 1 }))
    expect(tip()).toBeNull()
    // An institution's year in the matrix: one tab stop for all its cells.
    const clients = document.getElementById('clienti')!
    const cells = within(within(clients).getByRole('table')).getAllByRole('button')
    expect(cells.filter((cell) => cell.tabIndex === 0)).toHaveLength(1)
    act(() => cells[0]!.focus())
    expect(tip()).toContain('Orasul Otopeni, 2019')
    fireEvent.keyDown(cells[0]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cells[1])
    expect(cells[1]!.tabIndex).toBe(0)
    expect(cells[0]!.tabIndex).toBe(-1)
  })

  it('gives the months grid one tab stop, on its largest month, and a name to every month', () => {
    render(page({ timp: 'luni' }))
    const grid = within(document.getElementById('vanzari')!).getByRole('table', { name: /pe ani și luni/u })
    const months = within(grid).getAllByRole('button')
    expect(months.filter((month) => month.tabIndex === 0).map((month) => month.getAttribute('aria-label'))).toEqual([expect.stringMatching(/^decembrie 20\d\d: /u)])
    expect(months.every((month) => /^[a-z]+ 20\d\d: .+/u.test(month.getAttribute('aria-label') ?? ''))).toBe(true)
  })
})

/**
 * The firm's registry facts under the page's pinned ONRC scope: shown while
 * the record is the pinned scope's; hidden — the head silent, not even saying
 * that no company profile is available — before the page's own registry read answers (only the server's document
 * keeps them while it hydrates), when the registry moves, refuses the firm or
 * cannot be read; back only when the reader asks. SEAP's figures stand
 * throughout: they are not the registry's.
 */
describe('ProcurementSupplierPage — the firm’s registry facts under the pinned scope', () => {
  const MOVED = 'mock:onrc:published:mock-2:2:2'

  beforeEach(() => {
    navigate.mockReset()
    registry.capabilities = MOCK_REGISTRY_CAPABILITIES
    registry.company.mockReset()
    registry.company.mockReturnValue(new Promise(() => undefined))
  })

  /** Rendered, pinned to the supplier read's own scope, its firm's facts shown. */
  async function pinnedPage() {
    render(page())
    await pinned()
    expect(headLine()).toContain(FIRM_SENTENCE)
  }

  it('keeps showing a record of the pinned scope, and asks the registry for nothing more', async () => {
    render(page())
    await pinned()
    expect(headLine()).toMatch(/^Societate cu răspundere limitată din Otopeni, Ilfov\. În 2025 a vândut direct/u)
    expect(screen.getByText('Insolvență')).toBeInTheDocument()
    expect(screen.queryByTestId('company-registry-moved')).toBeNull()
    // The read's own record is current: the company page's read is never asked for.
    expect(registry.company).not.toHaveBeenCalled()
  })

  it('hides the firm’s facts when the registry moves, keeps SEAP’s, and shows the new record only when asked', async () => {
    await pinnedPage()
    await moveRegistry(movedCapabilities(MOVED))
    expect(await screen.findByTestId('company-registry-moved')).toBeInTheDocument()
    // Nothing of the registry: no sentence, no status, not even that no company profile is available.
    expect(headLine()).toMatch(/^În 2025 a vândut direct/u)
    expect(screen.queryByText('Insolvență')).toBeNull()
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    // SEAP's own figures stand.
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()
    expect(registry.company).not.toHaveBeenCalled()

    registry.company.mockResolvedValue(companyUnder(MOVED))
    fireEvent.click(screen.getByRole('button', { name: 'Arată datele actuale' }))
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
    expect(registry.company).toHaveBeenCalledWith('9813902', undefined, { publicMoney: false })
    expect(screen.queryByTestId('company-registry-moved')).toBeNull()
  })

  it('says nothing of a firm the moved registry no longer holds, not even that it has no company profile', async () => {
    await pinnedPage()
    await moveRegistry(movedCapabilities(MOVED))
    registry.company.mockResolvedValue(null)
    fireEvent.click(await screen.findByRole('button', { name: 'Arată datele actuale' }))
    await vi.waitFor(() => expect(registry.company).toHaveBeenCalled())
    await vi.waitFor(() => expect(headLine()).toMatch(/^În 2025 a vândut direct/u))
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    expect(screen.queryByText('Insolvență')).toBeNull()
    // The way to the company page stays: it says what the registry holds now.
    expect(screen.getByRole('link', { name: 'Profilul firmei' }).getAttribute('href')).toBe('/companies/9813902')
  })

  it('says a registry that cannot be read now, and keeps the firm’s facts hidden', async () => {
    await pinnedPage()
    await moveRegistry(movedCapabilities(MOVED))
    registry.company.mockRejectedValue(new Error('registry read failed'))
    fireEvent.click(await screen.findByRole('button', { name: 'Arată datele actuale' }))
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    expect(headLine()).toMatch(/^În 2025 a vândut direct/u)
  })

  it('hides the firm’s facts on an access withdrawal and does not bring them back by itself', async () => {
    await pinnedPage()
    await moveRegistry(movedCapabilities('mock:onrc:withdrawn:-:3:3', 'withdrawn'))
    expect(await screen.findByTestId('company-registry-moved')).toBeInTheDocument()
    expect(headLine()).not.toContain(FIRM_SENTENCE)
    // The registry recovers: still under the old pin, nothing switches until the reader asks.
    registry.company.mockResolvedValue(companyUnder(MOVED))
    await moveRegistry(movedCapabilities(MOVED))
    expect(screen.getByTestId('company-registry-moved')).toBeInTheDocument()
    expect(headLine()).not.toContain(FIRM_SENTENCE)
    expect(registry.company).not.toHaveBeenCalled()
  })

  it('shows none of them on a client-side visit until the page’s own registry read answers (C20-R2)', async () => {
    // A browser render: the supplier read (here the loader's, as a cached one would be) carries the firm's record.
    let answer: (capabilities: CompanyRegistryCapabilities) => void = () => undefined
    registry.capabilities = new Promise((resolve) => {
      answer = resolve
    })
    render(page())
    expect(headLine()).toMatch(/^În 2025 a vândut direct/u)
    expect(screen.queryByText('Insolvență')).toBeNull()
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    // SEAP's own figures do not wait for the registry.
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()

    await act(async () => answer(MOCK_REGISTRY_CAPABILITIES))
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
  })

  it('keeps them hidden when that registry read fails, and says the registry cannot be read now (C20-R2)', async () => {
    let fail: (error: Error) => void = () => undefined
    registry.capabilities = new Promise((_resolve, reject) => {
      fail = reject
    })
    render(page())
    await act(async () => fail(new Error('registry read failed')))
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    expect(headLine()).toMatch(/^În 2025 a vândut direct/u)
    expect(screen.queryByText('Insolvență')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()
  })

  it('hydrates the server’s document as rendered, keeps its firm while the first read is pending, and drops it if that read fails', async () => {
    let fail: (error: Error) => void = () => undefined
    registry.capabilities = new Promise((_resolve, reject) => {
      fail = reject
    })
    const html = renderToString(page())
    expect(html).toContain(FIRM_SENTENCE)
    const container = document.createElement('div')
    container.innerHTML = html
    document.body.appendChild(container)
    const recoverable: unknown[] = []
    let root: Root | undefined
    await act(async () => {
      root = hydrateRoot(container, page(), { onRecoverableError: (error) => recoverable.push(error) })
    })
    expect(recoverable).toEqual([])
    expect(container.textContent).toContain(FIRM_SENTENCE)

    await act(async () => fail(new Error('registry read failed')))
    await vi.waitFor(() => expect(container.querySelector('[data-testid="supplier-registry-unavailable"]')).not.toBeNull())
    expect(container.textContent).not.toContain(FIRM_SENTENCE)
    expect(container.textContent).toContain('Vânzări directe')
    act(() => root?.unmount())
    container.remove()
  })

  it('takes the firm’s facts from the company page’s read when the supplier read carried another scope', async () => {
    // The page first pins the current registry; the supplier read was answered under an older one.
    registry.capabilities = movedCapabilities(MOVED)
    registry.company.mockResolvedValue(companyUnder(MOVED))
    render(page())
    await vi.waitFor(() => expect(registry.company).toHaveBeenCalledWith('9813902', undefined, { publicMoney: false }))
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
    expect(screen.queryByTestId('company-registry-moved')).toBeNull()
  })
})

/**
 * The company page's read, once its answer is on screen, then failed (F22-R1):
 * the supplier read carries S0, the page pinned S1, the company page's read
 * answered S1 — and a later read of it fails. TanStack keeps the S1 answer in
 * the cache; none of it is shown. A refusal by the registry re-reads the
 * registry — once — and the record once it answers; an ordinary failure says
 * the registry cannot be read; a later success brings the facts back; and a
 * successful answer whose ONRC envelope is unavailable is an answer, not a
 * failure. SEAP's figures stand throughout. Through the app's own query client.
 */
describe('ProcurementSupplierPage — the company page’s read failing after its answer was shown (F22-R1)', () => {
  const S1 = 'mock:onrc:published:mock-2:2:2'
  const COMPANY = '9813902'
  const registryReads = () => vi.mocked(fetchCompanyRegistry).mock.calls.length

  beforeEach(() => {
    navigate.mockReset()
    vi.mocked(fetchCompanyRegistry).mockClear()
    registry.capabilities = movedCapabilities(S1)
    registry.company.mockReset()
    registry.company.mockResolvedValue(companyUnder(S1, 'COSTALEX RENOVARE SRL'))
  })

  /** The firm's facts as the company page's S1 answer gives them: its own name, sentence and status. */
  async function shownFromCompanyRead() {
    render(page({}, INITIAL, COMPANY, appQueryClient()))
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Costalex Renovare SRL')
    expect(screen.getByText('Insolvență')).toBeInTheDocument()
  }

  async function readCompanyAgain() {
    await act(async () => {
      await client.refetchQueries({ queryKey: scopedCompanyRecordQueryKey(COMPANY), exact: true })
    })
  }

  function noCompanyFacts() {
    expect(screen.queryByText(/Costalex Renovare/u)).toBeNull()
    expect(document.body.textContent).not.toContain(FIRM_SENTENCE)
    expect(screen.queryByText('Insolvență')).toBeNull()
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    // SEAP's own figures and ways in stand.
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Toate achizițiile directe/u }).length).toBeGreaterThan(0)
  }

  it('hides the shown answer when the registry refuses a later read, while the registry is re-read and after that fails', async () => {
    await shownFromCompanyRead()
    const before = registryReads()
    let failRegistry: (error: Error) => void = () => undefined
    registry.capabilities = new Promise((_resolve, reject) => {
      failRegistry = reject
    })
    registry.company.mockRejectedValue(refusedByRegistry('company registry scope changed during the request; retry'))
    await readCompanyAgain()

    // The refusal re-reads the registry; meanwhile nothing of the earlier answer is on screen.
    await vi.waitFor(() => expect(registryReads()).toBe(before + 1))
    noCompanyFacts()

    await act(async () => failRegistry(new Error('registry read failed')))
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    noCompanyFacts()
  })

  it('reads the record again once the registry confirms its scope, and stays a state — not a loop — if refused again', async () => {
    await shownFromCompanyRead()
    const before = registryReads()
    const companyReads = registry.company.mock.calls.length
    // Refused once, then answered under the same S1; the registry confirms S1.
    registry.company.mockRejectedValueOnce(refusedByRegistry('company registry scope changed during the request; retry'))
    await readCompanyAgain()
    // The refusal re-reads the registry, which confirms S1; the record is then read once more and shown again.
    await vi.waitFor(() => expect(registryReads()).toBe(before + 1))
    await vi.waitFor(() => expect(registry.company.mock.calls.length).toBe(companyReads + 2))
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Costalex Renovare SRL')

    // Refused again under the scope just confirmed: said as a state; the registry is not re-read again.
    registry.company.mockRejectedValue(refusedByRegistry('company registry scope changed during the request; retry'))
    await readCompanyAgain()
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    noCompanyFacts()
    await act(async () => {})
    expect(registryReads()).toBe(before + 1)
    expect(registry.company.mock.calls.length).toBe(companyReads + 3)
  })

  it('hides it on an ordinary failure without re-reading the registry, and shows the record again once a read succeeds', async () => {
    await shownFromCompanyRead()
    const before = registryReads()
    registry.company.mockRejectedValue(new Error('network down'))
    await readCompanyAgain()
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    noCompanyFacts()
    expect(registryReads()).toBe(before)

    registry.company.mockResolvedValue(companyUnder(S1, 'COSTALEX RENOVARE SRL'))
    await readCompanyAgain()
    await vi.waitFor(() => expect(headLine()).toContain(FIRM_SENTENCE))
    expect(screen.queryByTestId('supplier-registry-unavailable')).toBeNull()
  })

  it('hides a retained null the same way: a failed read is not the answer that there is no company profile', async () => {
    registry.company.mockResolvedValue(null)
    render(page({}, INITIAL, COMPANY, appQueryClient()))
    // A null is shown silently, like a record being checked: wait for the answer itself and for the registry reads
    // to settle, so the next read is a refetch of an answered query, not a read merged into the first one.
    await vi.waitFor(() => expect(client.getQueryState(scopedCompanyRecordQueryKey(COMPANY))?.status).toBe('success'))
    await vi.waitFor(() => expect(client.isFetching({ queryKey: ['company-registry'] })).toBe(0))
    await act(async () => {})
    expect(headLine()).toMatch(/^În 2025 a vândut direct/u)
    registry.company.mockRejectedValue(new Error('network down'))
    await readCompanyAgain()
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(NO_COMPANY_PROFILE, 'u'))).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()
  })

  it('shows a successful answer whose ONRC envelope is unavailable as the record it is, and hides it once a read fails', async () => {
    // The registry cannot answer now; the company page's read still answers, under that same scope, with its own name.
    const unavailable = { ...MOCK_REGISTRY_ENVELOPE, state: 'unavailable' as const, editionId: null, scopeKey: 'mock:onrc:unavailable:-:4:4' }
    registry.capabilities = { ...MOCK_REGISTRY_CAPABILITIES, registry: unavailable }
    const record = companyUnder(S1, 'COSTALEX RENOVARE SRL')
    registry.company.mockResolvedValue({
      ...record,
      legalForm: null,
      registrationDate: null,
      status: null,
      geography: null,
      codInmatriculare: null,
      registry: registryStateEvidence(unavailable, 'unavailable'),
    })
    render(page({}, INITIAL, COMPANY, appQueryClient()))
    await vi.waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Costalex Renovare SRL'))
    expect(screen.queryByTestId('supplier-registry-unavailable')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Cifre-cheie' })).getByText('Vânzări directe')).toBeInTheDocument()

    registry.company.mockRejectedValue(new Error('network down'))
    await readCompanyAgain()
    expect(await screen.findByTestId('supplier-registry-unavailable')).toBeInTheDocument()
    expect(screen.queryByText(/Costalex Renovare/u)).toBeNull()
  })
})
