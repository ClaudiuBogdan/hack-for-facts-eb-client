/**
 * The committee page and the Parliament's shared parts read in English (`?lang=en`): the committee dossier in each of
 * its states, its loading skeleton, the old shell with its tab row and data sheet, the search box, the filter button,
 * the heatmap's uncaptured day, the group breadcrumb, and the leftovers of the earlier batches (the result count, the
 * conflicting-positions note, the vote-kind chip, the speech date).
 *
 * The suite-wide macro mocks return the Romanian source, so this file swaps in macros that translate through the English
 * catalogue itself (`englishLingui`, shared with the other Parliament English tests). A string left outside Lingui never
 * reaches the catalogue, so it would still render Romanian here, and a wrapped string whose English entry is missing or
 * still holds the Romanian source would too. The suite's `useLingui` reports `en`, so dates and counts are English too.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { romanianGuard } from '../test-utils/english-lingui'
import type { ParliamentBillSummary, ParliamentCommitteeDetail, ParliamentCommitteeDocument, ParliamentMemberSpeech } from '@/schemas/parliament'

const lingui = await vi.hoisted(async () => {
  const { englishLingui } = await import('../test-utils/english-lingui')
  // This batch's own files win a template call that fits two entries (`din {from}` is also the legal pages').
  return englishLingui({
    own: /^#: src\/features\/parliament\/(components\/(parliament-(committee|shell|info-sheet|tab-nav|promo-card|debounced|filter-trigger|hub-activity|group-detail)|votes?-|member-speech-record)|lib\/(committee|formatting|votes-filter-state|parliament-sections))/m,
  })
})

vi.mock('@lingui/core/macro', () => ({ t: lingui.t, msg: lingui.t, defineMessage: <T,>(value: T) => value, plural: lingui.plural }))
vi.mock('@lingui/react/macro', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), Trans: lingui.Trans }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className, ...rest }: { readonly children?: ReactNode; readonly to: string; readonly className?: string }) => (
    <a href={to} className={className} aria-label={(rest as { readonly 'aria-label'?: string })['aria-label']}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
  useRouter: () => ({ buildLocation: vi.fn(), history: { createHref: vi.fn() }, navigate: vi.fn() }),
}))
vi.mock('./parliament-to-top-button', () => ({ ParliamentToTopButton: () => null }))
vi.mock('@/lib/scraper-references', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), isMockDataEnabled: () => true }))

const useCommitteeMock = vi.fn()
const useDocumentsMock = vi.fn()
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentCommittee: (key: string) => useCommitteeMock(key),
  useParliamentCommitteeDocuments: (key: string) => useDocumentsMock(key),
  useParliamentHub: () => ({
    data: { legislature: { label: '2024-2028' }, memberCountByChamber: { camera: 331, senat: 136 }, sources: ['cdep.ro', 'senat.ro'] },
    isError: false,
  }),
  useParliamentFreshness: () => ({ data: { lastLoadedAt: '2026-03-14T10:00:00Z', latestVoteDate: '2026-03-12' } }),
}))

const { ParliamentCommitteeDetailPage } = await import('./parliament-committee-detail-page')
const { ParliamentShell } = await import('./parliament-shell')
const { ParliamentInfoSheet } = await import('./parliament-info-sheet')
const { ParliamentPromoCard } = await import('./parliament-promo-card')
const { ParliamentDebouncedSearchInput } = await import('./parliament-debounced-search-input')
const { FilterTriggerButton } = await import('./parliament-filter-trigger-button')
const { ParliamentHubActivityHeatmap } = await import('./parliament-hub-activity-heatmap')
const { ParliamentGroupDetailSkeleton } = await import('./parliament-group-detail-skeleton')
const { VotesListPagination } = await import('./votes-list-pagination')
const { VoteKindChip } = await import('./vote-kind-chip')
const { MemberSpeechRecordCard } = await import('./member-speech-record-card')

/** Romanian the page's own words would leave behind if one were not translated, beside the common words. */
const ROMANIAN = romanianGuard([
  'Parlament\\w*', 'Comisi\\w*', 'Camera', 'Senat(?:ul|ului)?', 'Legislatura', 'membr[iu]', 'proiect\\w*', 'Vezi', 'Neafiliat', 'Toate', 'Caut\\w*', 'Descarc\\w*', 'Document(?:e|ele)', 'Conducere', 'Componen\\w*', 'afi\\w*', 'Arat\\w*', 'Niciun', 'Surs\\w*', 'Pagina', 'Lista', 'Mandat', 'Unele', 'Filtr\\w*', 'Prezentare', 'Stenograme', 'Ordinea', 'senatori', 'deputati', 'Despre', 'Date', 'Verifica\\w*', 'Ultima', 'Hotar\\w*', 'rezultat\\w*', 'pozi\\w*', 'Permanent\\w*', 'Comun\\w*', 'repartizate', 'incarcate', 'gasite', 'sedinte', 'Bugetul', 'Informatii', 'Sectiuni',
])

/** The innermost element whose whole text is `text`: for sentences that set their numbers in their own spans. */
function sentence(text: string): HTMLElement {
  const matches = screen.getAllByText((_, element) => element?.textContent === text)
  const innermost = matches[matches.length - 1]
  if (!innermost) throw new Error(`no element reads ${text}`)
  return innermost
}

/**
 * Text, placeholders, titles, alt text and accessible names: everything a reader or a screen reader meets. The
 * chambers' site names (senat.ro, cdep.ro) are source names, not Romanian words, and are left out.
 */
function pageText(): string {
  const attributes = [...document.body.querySelectorAll('[placeholder], [title], [aria-label], [alt]')].flatMap((node) =>
    ['placeholder', 'title', 'aria-label', 'alt'].map((name) => node.getAttribute(name) ?? ''),
  )
  return [document.body.textContent ?? '', ...attributes].join(' ').replace(/\b(?:senat|cdep)\.ro\b/gu, '')
}

const bill = (index: number, currentLocation: ParliamentBillSummary['currentLocation']): ParliamentBillSummary =>
  ({
    billId: `b${String(index)}`,
    number: `PL-x ${String(index)}/2025`,
    title: `Bill number ${String(index)}`,
    billType: 'guvern',
    originatingChamber: 'camera',
    currentLocation,
    currentStageLabel: 'In committee',
    legislatureId: '2024',
  }) as ParliamentBillSummary

/** A Chamber committee with a bureau, a roster that has an unlinked seat and an unaffiliated member, and more bills than the preview. */
const cameraCommittee: ParliamentCommitteeDetail = {
  committeeKey: 'camera_deputatilor:budget|2024',
  chamber: 'camera_deputatilor',
  name: 'Budget committee',
  legislature: '2024',
  committeeType: 'joint',
  sourceUrl: 'https://www.cdep.ro/co/comisii.dc?comi=1',
  members: [
    {
      membershipKey: 'k1',
      member: { mandateKey: 'dep-001', fullName: 'Ana Nord', groupName: 'Group A' },
      role: 'presedinte',
      joinedDate: '2024-12-20',
      isBureau: true,
      sourceUrl: 'https://www.cdep.ro/co/comisii.dc?comi=1',
    },
    { membershipKey: 'k2', member: { mandateKey: 'dep-002', fullName: 'Dan Vest' }, role: 'membru', leftDate: '2025-02-01', sourceUrl: 'https://www.cdep.ro/co/comisii.dc?comi=1' },
    { membershipKey: 'k3', role: 'membru', joinedDate: '2025-03-01', sourceUrl: 'https://www.cdep.ro/co/comisii.dc?comi=1' },
  ],
  linkedBills: Array.from({ length: 12 }, (_, index) => bill(index + 1, index % 2 === 0 ? 'senat' : 'presedinte')),
  linkedBillsTotal: 30,
  meetingsCount: 12,
}

/** A Senate committee the source told us little about: no roster, no bills, no meetings counted. */
const senateCommittee: ParliamentCommitteeDetail = {
  committeeKey: 'senat:special|2024',
  chamber: 'senat',
  name: 'Special committee',
  legislature: '2024',
  committeeType: 'special',
  sourceUrl: 'https://www.senat.ro/Comisii.aspx',
  members: [],
  linkedBills: [],
  linkedBillsTotal: 0,
  meetingsCount: 0,
}

const documents = (overrides: Record<string, unknown> = {}) => ({
  data: {
    pages: [
      {
        documents: [
          { documentId: 'd1', publishedAt: '2026-03-14', documentUrl: 'https://www.cdep.ro/d1.pdf', sourceUrl: 'https://www.cdep.ro/co/d1' },
          { documentId: 'd2', title: 'Meeting report', sourceUrl: 'https://www.cdep.ro/co/d2' },
        ] satisfies ParliamentCommitteeDocument[],
        total: 40,
        hasNextPage: true,
        endCursor: 'c1',
      },
    ],
  },
  isPending: false,
  isError: false,
  hasNextPage: true,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
  ...overrides,
})

const settled = (data: ParliamentCommitteeDetail) => ({ data, isPending: false, isError: false, refetch: vi.fn() })

beforeEach(() => {
  useCommitteeMock.mockReset()
  useDocumentsMock.mockReset()
})

describe('the committee page in English', () => {
  it('translates the dossier: breadcrumb, hero, bureau, roster, bills, documents and source note', () => {
    useCommitteeMock.mockReturnValue(settled(cameraCommittee))
    useDocumentsMock.mockReturnValue(documents())
    render(<ParliamentCommitteeDetailPage committeeKey={cameraCommittee.committeeKey} />)

    const breadcrumb = screen.getByRole('navigation', { name: 'You are here' })
    expect(within(breadcrumb).getByText('Parliament')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Committees')).toBeInTheDocument()
    expect(screen.getByText('Joint · Chamber of Deputies · 2024 legislature')).toBeInTheDocument()
    expect(screen.getByText('members')).toBeInTheDocument()
    expect(screen.getByText('bills assigned')).toBeInTheDocument()
    expect(screen.getByText('meetings')).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'Leadership' })).toBeInTheDocument()
    expect(screen.getByText('Chair')).toBeInTheDocument()
    expect(screen.getByText('Group A · from 20 December 2024')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Membership' })).toBeInTheDocument()
    expect(screen.getByText(/members, by group$/u)).toHaveTextContent('2 members, by group')
    fireEvent.click(screen.getByRole('button', { name: 'Unaffiliated (2)' }))
    expect(screen.getByText('until 1 February 2025')).toBeInTheDocument()
    expect(screen.getByText('from 1 March 2025')).toBeInTheDocument()
    expect(screen.getByLabelText('Mandate not linked to a profile')).toHaveTextContent('—')
    expect(screen.getByText('Some mandates are not yet linked to a profile.')).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'Bills' })).toBeInTheDocument()
    expect(sentence('showing 10 of 30')).toBeInTheDocument()
    expect(screen.getByLabelText('Search for a bill by title or number')).toHaveAttribute('placeholder', 'Search by title or number…')
    const status = screen.getByLabelText('Bill status filter')
    expect(within(status).getAllByRole('option').map((option) => option.textContent)).toEqual(['All statuses', 'Awaiting promulgation', 'In the Senate'])

    fireEvent.click(screen.getByRole('button', { name: 'Show all 12 loaded bills' }))
    expect(screen.getByText(/^Showing the first/u)).toHaveTextContent('Showing the first 12 of the 30 bills linked to this committee.')

    expect(screen.getByRole('heading', { name: 'Documents' })).toBeInTheDocument()
    expect(sentence('showing 2 of 40')).toBeInTheDocument()
    expect(screen.getByText('Document untitled in the source')).toBeInTheDocument()
    expect(screen.getByText('14 March 2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download Document untitled in the source' })).toHaveTextContent('Download')
    expect(screen.getByRole('link', { name: 'View on cdep.ro: Meeting report' })).toHaveTextContent('View on cdep.ro')
    expect(screen.getByRole('button', { name: 'Load more documents' })).toBeInTheDocument()

    expect(screen.getByText(/^Source: cdep\.ro\./u)).toHaveTextContent(
      "Source: cdep.ro. The membership, roles and links to bills come from the chamber's official page.",
    )
    expect(screen.getByRole('link', { name: "The committee's official page" })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a filter that matches nothing, and the count it reports', () => {
    useCommitteeMock.mockReturnValue(settled(cameraCommittee))
    useDocumentsMock.mockReturnValue(documents({ isFetchingNextPage: true }))
    render(<ParliamentCommitteeDetailPage committeeKey={cameraCommittee.committeeKey} />)

    fireEvent.change(screen.getByLabelText('Search for a bill by title or number'), { target: { value: 'zzz' } })
    expect(sentence('0 of 12 loaded bills')).toBeInTheDocument()
    expect(screen.getByText('No bill matches the filters')).toBeInTheDocument()
    expect(screen.getByText(/^The search covers/u)).toHaveTextContent('The search covers the 12 bills loaded for this committee.')
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Search for a bill by title or number'), { target: { value: 'Bill' } })
    expect(screen.getByRole('button', { name: 'Show all 12 matching bills' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the notices of a Senate committee with no roster, bills or meeting count, and a failed documents read', () => {
    useCommitteeMock.mockReturnValue(settled(senateCommittee))
    useDocumentsMock.mockReturnValue(documents({ data: undefined, isError: true }))
    render(<ParliamentCommitteeDetailPage committeeKey={senateCommittee.committeeKey} />)

    expect(screen.getByText('Special · Romanian Senate · 2024 legislature')).toBeInTheDocument()
    expect(screen.getByText(/^The source does not publish/u)).toHaveTextContent(
      "The source does not publish this committee's membership. A missing list does not mean the committee has no members.",
    )
    expect(screen.getByText(/^We found no bills/u)).toHaveTextContent(
      'We found no bills linked to this committee in the source data. A missing list does not mean the committee has been inactive.',
    )
    expect(screen.getByText(/^The committee's documents could not be loaded/u)).toBeInTheDocument()
    expect(screen.getByText('The number of meetings of this committee is not yet available.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'List of committees on senat.ro' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the documents loading and empty states, and the page skeleton', () => {
    useCommitteeMock.mockReturnValue(settled(senateCommittee))
    useDocumentsMock.mockReturnValue(documents({ data: undefined, isPending: true }))
    const pending = render(<ParliamentCommitteeDetailPage committeeKey={senateCommittee.committeeKey} />)
    expect(screen.getByRole('status', { name: "Loading the committee's documents" })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    pending.unmount()

    useDocumentsMock.mockReturnValue(documents({ data: { pages: [{ documents: [], total: 0, hasNextPage: false, endCursor: null }] }, hasNextPage: false }))
    const empty = render(<ParliamentCommitteeDetailPage committeeKey={senateCommittee.committeeKey} />)
    expect(screen.getByText('We found no documents published by this committee in the source data.')).toBeInTheDocument()
    empty.unmount()

    useCommitteeMock.mockReturnValue({ data: undefined, isPending: true, isError: false, refetch: vi.fn() })
    render(<ParliamentCommitteeDetailPage committeeKey={senateCommittee.committeeKey} />)
    expect(screen.getByLabelText('Loading the committee')).toHaveAttribute('aria-busy', 'true')
    expect(pageText()).not.toMatch(ROMANIAN)
  })
})

describe("the Parliament's shared parts in English", () => {
  it('translates the old shell: title, lede, meta line, chamber counts, info button and tab row', () => {
    render(
      <ParliamentShell activeTab="comisii">
        <span />
      </ParliamentShell>,
    )

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Parliamentof Romania')
    expect(screen.getByText(/^Romania's Parliament is made up/u)).toBeInTheDocument()
    expect(screen.getByText(/^2024-2028 · Updated/u)).toHaveTextContent(/· latest recorded vote: 12 March 2026$/u)
    expect(screen.getByText('deputies')).toBeInTheDocument()
    expect(screen.getByText('senators')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'About the data' })).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Parliament sections' })
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Overview',
      'Votes',
      'Transcripts',
      'Bills',
      'Members of Parliament',
      'Committees',
      'Agenda',
    ])
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the data sheet and the promo card', () => {
    const sheet = render(<ParliamentInfoSheet open onOpenChange={vi.fn()} lastSyncedAt="2026-03-14T10:00:00Z" />)

    expect(screen.getByRole('heading', { name: 'About the data' })).toBeInTheDocument()
    expect(screen.getByText('Sources, limitations and context for the Parliament section.')).toBeInTheDocument()
    expect(screen.getByText(/^Last synced:/u)).toHaveTextContent(/^Last synced: 14 March 2026/u)
    expect(screen.getByText(/^Data compiled from/u)).toHaveTextContent(
      'Data compiled from cdep.ro and senat.ro. Check critical information on the official websites of the Chamber of Deputies and the Senate.',
    )
    expect(screen.getByText(/^Individual votes may be incomplete/u)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Chamber of Deputies' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Romanian Senate' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Budget of the parliamentary institutions' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    // The open sheet is modal and hides the rest of the page, so the card is read on its own.
    sheet.unmount()

    render(<ParliamentPromoCard />)
    expect(screen.getByRole('heading', { name: 'Parliament of Romania' })).toBeInTheDocument()
    expect(screen.getByText('Members, groups and legislative votes.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the search box, the filter button, the uncaptured heatmap day and the group breadcrumb', () => {
    render(
      <>
        <ParliamentDebouncedSearchInput value="tax" onCommit={vi.fn()} placeholder="e.g. tax" inputId="q" ariaLabel="Search" />
        <FilterTriggerButton activeCount={2} onClick={vi.fn()} />
        <ParliamentHubActivityHeatmap
          ariaLabel="Activity"
          window={{ startIso: '2026-03-01', endIso: '2026-03-07', years: [2026], anchorYear: 2026 }}
          days={new Map()}
          status="ready"
          errorLead="Failed"
          emptyLabel="Empty"
          bucketOf={() => 1}
          isCovered={() => false}
          cta={null}
        />
        <ParliamentGroupDetailSkeleton />
      </>,
    )

    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Filters/u })).toHaveTextContent('Filters2')
    expect(screen.getAllByRole('img', { name: /^2026-03-0\d — we did not collect this day$/u }).length).toBeGreaterThan(0)
    expect(screen.getByText('Fewer')).toBeInTheDocument()
    expect(screen.getByText('More')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'You are here' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })
})

describe('the earlier batches’ leftovers in English', () => {
  it('counts one result in the singular, and names a decision vote plainly', () => {
    render(
      <>
        <VotesListPagination page={1} totalPages={1} total={1} onPageChange={vi.fn()} />
        <VoteKindChip kind="chamber_decision" />
      </>,
    )

    expect(screen.getByText(/result$/u)).toHaveTextContent(/^1 result$/u)
    expect(screen.getByText('Decision')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('dates a speech in the page language', () => {
    const speech: ParliamentMemberSpeech = {
      speechKey: 'm:sp:0',
      spokenAt: '2026-03-20',
      summary: 'A speech on local investment.',
      chamber: 'comun',
      sourceUrl: 'https://www.cdep.ro/pls/steno/steno2015.stenograma?ids=9000',
      sourceUrlKind: 'exact',
      isCanonical: false,
    }
    render(<MemberSpeechRecordCard speech={speech} />)

    expect(screen.getByText('20 March 2026')).toBeInTheDocument()
    expect(screen.getByText('Joint sitting')).toBeInTheDocument()
  })
})
