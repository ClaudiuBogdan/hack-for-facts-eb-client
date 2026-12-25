import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { CompanyRegistryCapabilities } from '@/schemas/private-company-registry'
import { companyProfile, financialYear } from '../../lib/company-profile.fixture'
import { MOCK_REGISTRY_CAPABILITIES, MOCK_REGISTRY_ENVELOPE, mockRegistryEvidence, registryStateEvidence } from '../../mocks/fixtures/registry'
import { CompanyProfilePage } from './company-profile-page'

/**
 * The profile under the ONRC registry contract: it is shown only under the
 * scope the page pinned; a move during a dependent read hides it until the
 * reader asks; a conflict is listed, never resolved; a CUI outside the
 * edition is outside the edition, not unregistered, its financial and fiscal
 * content still served; a comparison is said only when it says something; the
 * recorded date is ONRC's civil date, never a founding date; the source line
 * names the edition and a mock as a mock.
 */

const registry = vi.hoisted(() => ({
  next: null as unknown,
  diff: vi.fn(),
  history: vi.fn(),
}))

vi.mock('../../api/private-company-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/private-company-api')>()),
  fetchCompanyMainActivityHistory: (...args: unknown[]) => registry.history(...args),
  // The public money, read on its own: none here (no request leaves the test).
  fetchCompanyPublicMoney: async () => null,
}))

vi.mock('../../api/company-registry-api', () => ({
  fetchCompanyRegistry: vi.fn(async () => registry.next),
  fetchCompanyRegistrationDiff: (...args: unknown[]) => registry.diff(...args),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'ro' } }]),
}))

// The page's SEAP read (`useCompanySupplierSlice`, over these options): never answering, as the SEAP part is not under test.
vi.mock('@/features/procurement/hooks/use-procurement-data', () => ({
  useProcurementSupplierSlice: () => ({ data: undefined, isError: false, isPending: false, refetch: vi.fn() }),
  procurementSupplierSliceQueryOptions: (cui: string) => ({ queryKey: ['procurement', 'company-procurement', cui], queryFn: () => new Promise(() => undefined) }),
}))

vi.mock('../../hooks/use-company-litigation-shown', () => ({ useCompanyLitigationShown: () => null }))
vi.mock('../../api/company-pnrr-contracts', () => ({ fetchCompanyPnrrContracts: async () => ({ totalCount: 0, capturedAt: null, nodes: [] }) }))

vi.mock('@/lib/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils')>()),
  getUserLocale: () => 'ro',
}))

const FIRST_EDITION = { fromEditionId: null, toEditionId: 'mock-1', fromCaptureDate: null, toCaptureDate: null, status: 'not_comparable', reason: 'first_edition', changes: [] }

function page(profile: PrivateCompanyProfile) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <CompanyProfilePage profile={profile} cui={profile.cui ?? ''} search={{}} />
    </QueryClientProvider>
  )
}

const otherScope = (scopeKey: string): CompanyRegistryCapabilities => ({ ...MOCK_REGISTRY_CAPABILITIES, registry: { ...MOCK_REGISTRY_ENVELOPE, editionId: 'mock-2', scopeKey } })

const registryFact = (term: string) => screen.getByText(term, { selector: 'dt' }).nextElementSibling?.textContent

describe('CompanyProfilePage under the ONRC registry contract', () => {
  beforeEach(() => {
    registry.next = MOCK_REGISTRY_CAPABILITIES
    registry.diff.mockReset()
    registry.diff.mockResolvedValue(FIRST_EDITION)
  })

  it('shows nothing of an answer read under another scope than the one the page pinned', async () => {
    registry.next = otherScope('mock:onrc:published:mock-2:2:2')
    render(page(companyProfile()))
    expect(await screen.findByRole('status', { name: 'Se încarcă profilul firmei' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeNull()
    expect(registry.diff).not.toHaveBeenCalled()
  })

  it('hides the profile when the registry moves during a dependent read, until the reader asks', async () => {
    const { CompanyRegistryScopeMovedError } = await import('../../api/company-registry-errors')
    registry.diff.mockImplementation(async () => {
      registry.next = otherScope('mock:onrc:published:mock-2:2:2')
      throw new CompanyRegistryScopeMovedError('mock:onrc:published:mock-2:2:2')
    })
    render(page(companyProfile()))
    expect(await screen.findByTestId('company-profile-registry-moved')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeNull()
    // Asking for the current record never shows the old answer under the new scope.
    fireEvent.click(screen.getByRole('button', { name: 'Arată datele actuale' }))
    expect(screen.queryByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeNull()
  })

  /**
   * History caches of the owning company (OUTCOMES stale, so opening the history reads it again; EVIDENCE fresh and
   * public) and of an unrelated company, kept forever unless actively removed (no garbage collection can pass a test).
   */
  async function seedHistories(client: ReturnType<typeof createTestQueryClient>, profile: PrivateCompanyProfile) {
    const { mainActivityHistoryKey } = await import('../../hooks/use-company-main-activity-history')
    const cui = profile.cui ?? ''
    const identity = profile.mainActivity?.activity?.cacheKey ?? ''
    const scopeKey = profile.registry.registry.scopeKey
    client.setQueryDefaults(['company-main-activity-history'], { gcTime: Infinity })
    const publicPage = (kind: 'OUTCOMES' | 'EVIDENCE') => ({
      pages: [{ status: 'page', page: { state: 'AVAILABLE', kind, outcomes: [], evidence: [], nextCursor: null, scopeKey } }],
      pageParams: [null],
    })
    client.setQueryData(mainActivityHistoryKey(cui, 'OUTCOMES', identity, scopeKey), publicPage('OUTCOMES'), { updatedAt: 1 })
    client.setQueryData(mainActivityHistoryKey(cui, 'EVIDENCE', identity, scopeKey), publicPage('EVIDENCE'))
    const unrelated = mainActivityHistoryKey('9999999', 'OUTCOMES', identity, scopeKey)
    client.setQueryData(unrelated, publicPage('OUTCOMES'))
    const owning = () => client.getQueryCache().findAll({ queryKey: ['company-main-activity-history', cui] })
    return { owning, unrelated }
  }

  it('a main activity history answering that the company is no longer public withdraws the whole answer through the privacy path, purges every owning-company history and reads the profile again', async () => {
    const { MAIN_ACTIVITIES, assignedRead } = await import('../../mocks/fixtures/main-activity')
    registry.history.mockReset()
    registry.history.mockResolvedValue({ status: 'not_public' })
    const client = createTestQueryClient()
    // The profile reread is held pending: whatever is checked below holds before it answers.
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockImplementation(() => new Promise<void>(() => undefined))
    const profile = companyProfile({ mainActivity: assignedRead(MAIN_ACTIVITIES.omvLeadingZero) })
    const { owning, unrelated } = await seedHistories(client, profile)
    expect(owning()).toHaveLength(2)
    render(
      <QueryClientProvider client={client}>
        <CompanyProfilePage profile={profile} cui={profile.cui ?? ''} search={{}} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeInTheDocument()
    // Both seeded histories survive the first render (same identity and scope: nothing to purge yet).
    expect(owning()).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Istoricul activității principale presupuse' }))
    // Nothing of the company while it is read again — its main activity least of all.
    expect(await screen.findByRole('status', { name: 'Se încarcă profilul firmei' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeNull()
    expect(screen.queryByTestId('company-main-activity')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Extracția petrolului brut|Corespondent ONRC/u)
    expect(registry.history).toHaveBeenCalledTimes(1)
    // The activities band is unmounted by the withdrawal, yet no history of the owning company is left — the loaded
    // public EVIDENCE page included — and none comes back; another company's history is untouched.
    await waitFor(() => expect(owning()).toHaveLength(0))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(owning()).toHaveLength(0)
    expect(registry.history).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(unrelated)).toBeDefined()
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['private-company', profile.cui], exact: true })
  })

  it('the registration diff finding the company gone purges its main activity histories too (the same owning privacy path)', async () => {
    const { MAIN_ACTIVITIES, assignedRead } = await import('../../mocks/fixtures/main-activity')
    const { CompanyRegistryParentMissingError } = await import('../../api/company-registry-errors')
    registry.diff.mockRejectedValue(new CompanyRegistryParentMissingError())
    registry.history.mockReset()
    const client = createTestQueryClient()
    vi.spyOn(client, 'invalidateQueries').mockImplementation(() => new Promise<void>(() => undefined))
    const profile = companyProfile({ mainActivity: assignedRead(MAIN_ACTIVITIES.omvLeadingZero) })
    const { owning, unrelated } = await seedHistories(client, profile)
    render(
      <QueryClientProvider client={client}>
        <CompanyProfilePage profile={profile} cui={profile.cui ?? ''} search={{}} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('status', { name: 'Se încarcă profilul firmei' })).toBeInTheDocument()
    await waitFor(() => expect(owning()).toHaveLength(0))
    expect(client.getQueryData(unrelated)).toBeDefined()
    expect(registry.history).not.toHaveBeenCalled()
  })

  it('negative control: an ordinary history transport failure withdraws nothing — the company, its main activity and its other history stay', async () => {
    const { MAIN_ACTIVITIES, assignedRead } = await import('../../mocks/fixtures/main-activity')
    registry.history.mockReset()
    registry.history.mockRejectedValue(new Error('fetch failed'))
    const client = createTestQueryClient()
    const invalidate = vi.spyOn(client, 'invalidateQueries').mockImplementation(() => new Promise<void>(() => undefined))
    const profile = companyProfile({ mainActivity: assignedRead(MAIN_ACTIVITIES.omvLeadingZero) })
    const { owning } = await seedHistories(client, profile)
    render(
      <QueryClientProvider client={client}>
        <CompanyProfilePage profile={profile} cui={profile.cui ?? ''} search={{}} />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Istoricul activității principale presupuse' }))
    expect(await screen.findByTestId('company-main-activity-history-failed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: '66 Jack SRL' })).toBeInTheDocument()
    expect(screen.getByTestId('company-main-activity')).toBeInTheDocument()
    // The failed OUTCOMES read and the loaded EVIDENCE page are both still held; the profile is not withdrawn.
    expect(owning()).toHaveLength(2)
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['private-company', profile.cui], exact: true })
  })

  it('lists an „în funcțiune" observation beside a conflicting one, choosing neither', async () => {
    const conflict = mockRegistryEvidence({
      identifier: 'J16/44/1996',
      legalForm: 'SRL',
      recordedDate: '1996-02-28',
      countyCode: 'CJ',
      statusCodes: ['1048', '1070'],
    })
    render(page(companyProfile({ status: null, registry: conflict })))
    // The head's chip and the registry facts both say it; neither names a status.
    expect(await screen.findAllByText('Mai multe coduri de stare ONRC')).toHaveLength(2)
    // Why, a tap away beside the chip rather than a notice under the head.
    expect(screen.queryByText(/între care una „în funcțiune”/u)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Despre starea din registru' }))
    expect(await screen.findByText(/între care „în funcțiune”; unele pot fi mențiuni, nu stări\. Toate sunt listate/u)).toBeInTheDocument()
    const evidence = within(screen.getByTestId('company-registry-evidence'))
    expect(evidence.getByText(/^1048 · funcțiune; 1070 · faliment · Cluj$/u)).toBeInTheDocument()
    expect(evidence.getByText('(are o înscriere „în funcțiune” alături de alte stări)')).toBeInTheDocument()
    expect(evidence.getByText('Denumirile stărilor sunt din nomenclatorul aplicației, nu etichete publicate de ONRC.')).toBeInTheDocument()
  })

  it('says a CUI outside the edition is not an unregistered company, and keeps its financial content', async () => {
    const outside = companyProfile({
      nameSource: 'core_organization',
      legalForm: null,
      registrationDate: null,
      status: null,
      geography: null,
      codInmatriculare: null,
      registry: registryStateEvidence(MOCK_REGISTRY_ENVELOPE, 'not_in_edition'),
      financials: [financialYear(2024, { turnover: 1_000_000, employees: 4 })],
    })
    render(page(outside))
    expect(await screen.findByText('Fără profil în ediția ONRC')).toBeInTheDocument()
    expect(screen.getAllByText(/Asta nu înseamnă că firma nu este înregistrată\./u).length).toBeGreaterThan(0)
    expect(screen.getByText(/numele din directorul platformei, nu din ediția ONRC/u)).toBeInTheDocument()
    expect(screen.getByText('Cifra de afaceri, 2024')).toBeInTheDocument()
    // Nothing to compare: the edition holds no profile, so no comparison is asked.
    expect(registry.diff).not.toHaveBeenCalled()
  })

  it('says nothing of a comparison that says nothing — a first edition is never a disappearance', async () => {
    render(page(companyProfile()))
    await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })
    await waitFor(() => expect(registry.diff).toHaveBeenCalled())
    expect(screen.queryByTestId('company-registry-diff')).toBeNull()
    expect(document.body.textContent).not.toMatch(/dispăr|radiere|ediție anterioară/u)
  })

  it('says what changed since the edition before', async () => {
    registry.diff.mockResolvedValue({
      ...FIRST_EDITION,
      fromEditionId: 'mock-0',
      fromCaptureDate: '2026-06-01',
      status: 'changed',
      reason: null,
      changes: [{ field: 'locality', from: 'Gherla', to: 'Dej' }],
    })
    render(page(companyProfile()))
    expect(await screen.findByTestId('company-registry-diff')).toHaveTextContent(/^Față de ediția din .+, s-au schimbat înscrierile pentru: /u)
  })

  const NO_TAX_DATA = 'Nu afișăm date fiscale ANAF pentru acest cod.'

  it('shows one sentence without a tax answer, in place of the tax lines', async () => {
    const fiscal = { vatPayer: null, inactive: null, recorded: false, asOfDate: null, fiscalCaen: null }
    for (const financials of [[], [financialYear(2024, { turnover: 1_000_000, sourceSystem: 'anaf' })]]) {
      const view = render(page(companyProfile({ fiscal, financials })))
      await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })
      expect(registryFact('Date fiscale (ANAF)')).toBe(NO_TAX_DATA)
      expect(screen.queryByText('TVA (ANAF)')).toBeNull()
      expect(screen.queryByText('Lista contribuabililor inactivi (ANAF)')).toBeNull()
      view.unmount()
    }
  })

  it('shows no presumed main activity without a tax answer, and reads no history of it', async () => {
    const { ACTIVITY_SELECTIONS, activitySelectionFixture } = await import('../../mocks/fixtures/activity-selection')
    registry.history.mockReset()
    const fiscal = { vatPayer: null, inactive: null, recorded: false, asOfDate: null, fiscalCaen: null }
    const activitySelection = activitySelectionFixture({ ...ACTIVITY_SELECTIONS.onrcMultipleDiffers, anafCode: null, anafCodeForm: 'absent', anafCodeUsable: false, anafStatusDate: null, agreement: 'anaf_missing' })
    render(page(companyProfile({ fiscal, activitySelection, sources: [{ id: 'onrc', snapshotDate: '2026-07-08' }] })))
    await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })
    fireEvent.click(screen.getByRole('button', { name: 'De ce nu e selectată niciuna' }))
    expect(await screen.findByTestId('company-activity-selection-dates')).toHaveTextContent(/^ediția ONRC publicată pe [^·]+$/u)
    expect(screen.queryByTestId('company-main-activity')).toBeNull()
    const said = (document.body.textContent ?? '').split(NO_TAX_DATA)
    expect(said).toHaveLength(3)
    expect(said.join('').replace(/Date fiscale \(ANAF\)/gu, '')).not.toMatch(/ANAF/u)
    expect(registry.history).not.toHaveBeenCalled()
  })

  it('keeps the tax lines of a served record, an unknown value as a dash', async () => {
    render(page(companyProfile({ fiscal: { vatPayer: null, inactive: null, recorded: true, asOfDate: null, fiscalCaen: null } })))
    await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })
    expect([registryFact('TVA (ANAF)'), registryFact('Lista contribuabililor inactivi (ANAF)')]).toEqual(['—', '—'])
    expect(document.body.textContent).not.toContain(NO_TAX_DATA)
  })

  it('gives the date ONRC recorded, at day precision — never a founding year or an age', async () => {
    render(page(companyProfile()))
    await screen.findByRole('heading', { level: 1, name: '66 Jack SRL' })
    expect(registryFact('Data înregistrată de ONRC')).toMatch(/^26 nov\.? 2007$/u)
    expect(document.body.textContent).not.toMatch(/înființat|înregistrată în 2007|de \d+ ani/u)
  })

  it('names the edition behind the registry facts, and says a mock is a mock', async () => {
    render(page(companyProfile()))
    expect(await screen.findByTestId('company-sources-line')).toHaveTextContent(/ediția mock-1 publicată pe .*date de test, nu din registru/u)
  })

  it('says an unpublished registry as a state, asks no comparison, and keeps fiscal and financial content', async () => {
    const unpublished = { ...MOCK_REGISTRY_ENVELOPE, state: 'unpublished' as const, editionId: null, scopeKey: 'mock:onrc:unpublished' }
    registry.next = { ...MOCK_REGISTRY_CAPABILITIES, registry: unpublished }
    render(
      page(
        companyProfile({
          status: null,
          legalForm: null,
          registrationDate: null,
          registry: registryStateEvidence(unpublished, 'unpublished'),
          financials: [financialYear(2024, { turnover: 1_000_000 })],
        }),
      ),
    )
    expect(await screen.findByText('Registru indisponibil')).toBeInTheDocument()
    expect(screen.getAllByText(/nu are încă o ediție publicată/u).length).toBeGreaterThan(0)
    expect(screen.getByText('Cifra de afaceri, 2024')).toBeInTheDocument()
    expect(registry.diff).not.toHaveBeenCalled()
  })
})
