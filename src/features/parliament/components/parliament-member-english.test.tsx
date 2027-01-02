/**
 * The member profile read in English (`?lang=en`).
 *
 * The suite-wide macro mocks return the Romanian source, so this file swaps in macros that translate through the English
 * catalogue itself (`englishLingui`, the same harness the bill pages' English test uses). A string left outside Lingui
 * never reaches the catalogue, so it would still render Romanian here, and a wrapped string whose English entry is
 * missing or still holds the Romanian source would too.
 */
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { romanianGuard } from '../test-utils/english-lingui'
import type { MemberSpeechesSearch, MemberVotesSearch, ParliamentMember, ParliamentMemberSpeech } from '@/schemas/parliament'

const lingui = await vi.hoisted(async () => {
  const { englishLingui } = await import('../test-utils/english-lingui')
  // The member pages' own files win a template call that fits two entries.
  return englishLingui({ own: /^#: src\/features\/parliament\/(components\/member-|lib\/(formatting|member-detail-nav|committee-format))/m })
})

vi.mock('@lingui/core/macro', () => ({ t: lingui.t, msg: lingui.t, defineMessage: <T,>(value: T) => value, plural: lingui.plural }))
// `useLingui` stays the suite's: it reports `en`, so the page's dates and numbers are English too.
vi.mock('@lingui/react/macro', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), Trans: lingui.Trans }))

const profileMock = vi.fn()
const initiativesMock = vi.fn()
const votingHistoryMock = vi.fn()

vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentMemberProfile: () => profileMock() as unknown,
  useParliamentMemberInitiatives: () => initiativesMock() as unknown,
  useParliamentMemberVotingHistory: () => votingHistoryMock() as unknown,
  useParliamentMemberVoteActivity: () => ({ data: undefined, isLoading: false }),
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className }: { readonly children?: ReactNode; readonly to: string; readonly className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/components/auth/use-paging-gate', () => ({ usePagingGate: () => 'open', useHoldLaterPage: () => false }))
// Their own strings are covered where they live; this file pins the member pages' own.
vi.mock('@/components/auth/sign-in-to-see-more', () => ({ SignInToSeeMore: () => null }))
vi.mock('./parliament-way-back-line', () => ({ ParliamentRecordWayBack: () => null }))
vi.mock('./parliament-to-top-button', () => ({ ParliamentToTopButton: () => null }))
vi.mock('./votes-list-pagination', () => ({ VotesListPagination: () => null }))
vi.mock('./ai-summary-card', () => ({ AiSummaryCard: () => null }))
vi.mock('./member-vote-activity-heatmap', () => ({ MemberVoteActivityHeatmap: () => null }))

const { MemberProfileLayout } = await import('./member-profile-layout')
const { MemberDetailHero } = await import('./member-detail-hero')
const { MemberOverviewTab } = await import('./member-overview-tab')
const { TranscriptGapNotes } = await import('./transcript-gap-notes')
const { MemberCommitteesSection } = await import('./member-committees-section')
const { MemberContactTab } = await import('./member-contact-tab')
const { MemberVotingTab } = await import('./member-voting-tab')
const { MemberVotesFilterSheet } = await import('./member-votes-filter-sheet')
const { MemberSpeechesActiveFilters, MemberSpeechesFilterSheet } = await import('./member-speeches-filter-sheet')
const { MemberSpeechRecordCard } = await import('./member-speech-record-card')
const { MemberInitiativeTab } = await import('./member-initiative-tab')
const { MemberIntrebariTab } = await import('./member-intrebari-tab')
const { MemberIntereseTab } = await import('./member-interese-tab')
const { MemberAlegeriTab } = await import('./member-alegeri-tab')
const { MemberPortretTab } = await import('./member-portret-tab')
const { MemberProfileSkeleton } = await import('./member-profile-skeleton')
const { MemberListRow } = await import('./member-list-row')

/** A deputy whose mandate ended, so every "former" line renders. Data values are kept free of Romanian words. */
const formerDeputy = {
  memberId: '2:2024:7',
  firstName: 'Ion',
  lastName: 'Popescu',
  chamber: 'camera',
  groupId: 'g-1',
  groupName: 'PNL',
  judetSlug: 'cluj',
  judetName: 'Cluj',
  isCurrent: false,
  mandateStart: '2024-12-20',
  mandateEndDate: '2025-06-03',
  mandateEndReason: 'resigned',
  committees: [],
  contact: { website: 'https://www.cdep.ro/profile/7', cvUrl: 'https://www.cdep.ro/cv/7.pdf', phone: '+40 21 000 0000' },
} as unknown as ParliamentMember

const sittingSenator = {
  ...formerDeputy,
  memberId: '1:2024:3',
  chamber: 'senat',
  isCurrent: true,
  mandateEndDate: undefined,
  mandateEndReason: undefined,
  contact: undefined,
} as unknown as ParliamentMember

/** Romanian the page's own words would leave behind if one were not translated, beside the common words. */
const ROMANIAN = romanianGuard([
  'Parlament\\w*', 'Camera', 'Senat(?:ul)?', 'Comisi\\w*', 'Birou', 'Sursa', 'Filtre', 'Vezi', 'Lege', 'Depus\\w*', 'Ales', 'Neales', 'Procent\\w*', 'Rezultat\\w*', 'Curent', 'Prezent', 'Reprezentare', 'Afiliere', 'Istoric', 'parlamentar\\w*', 'membru', 'grupului', 'Vot', 'Ziua', 'Perioad\\w*', 'Contine', 'Portret\\w*', 'Tipul', 'Inchide', 'Sterge', 'Mandat', 'Pre\\w*edinte', 'Secretar', 'Transcriere\\w*', 'Ascunde', 'deputat',
])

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

const settled = <T,>(data: T) => ({ data, isLoading: false, isError: false, error: null, refetch: vi.fn() })

beforeEach(() => {
  profileMock.mockReset()
  initiativesMock.mockReset()
  votingHistoryMock.mockReset()
})

describe('the member profile in English', () => {
  it('translates the hero, the ended-mandate note and the section menu', () => {
    render(
      <MemberProfileLayout member={formerDeputy} activeTab="overview">
        <span />
      </MemberProfileLayout>,
    )

    expect(screen.getByText('Chamber of Deputies')).toBeInTheDocument()
    expect(screen.getByText('Mandate ended')).toBeInTheDocument()
    expect(screen.getByText(/^Ion Popescu was a deputy for the/u)).toHaveTextContent('Ion Popescu was a deputy for the Cluj constituency and a member of the PNL group.')
    expect(screen.getByRole('link', { name: 'Cluj' })).toHaveAttribute('href', '/parlament/grupuri')
    expect(screen.getByText(/^Mandate ended on 3 June 2025 \(resigned\)\./u)).toHaveTextContent('The votes, questions and initiatives below stay attributed to this mandate.')
    expect(screen.getByLabelText('Initials IP')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Member profile sections' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Contact information' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voting history' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the sitting member line', () => {
    render(
      <MemberProfileLayout member={sittingSenator} activeTab="overview">
        <span />
      </MemberProfileLayout>,
    )

    expect(screen.getByText(/^Ion Popescu is a senator/u)).toHaveTextContent('Ion Popescu is a senator for the Cluj constituency and a member of the PNL group.')
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('says unaffiliated, not a member of a group, for one who has none', () => {
    const own = { groupId: 'neafiliati-senat', groupName: 'Neafiliati' }
    const { unmount } = render(<MemberDetailHero member={{ ...sittingSenator, ...own }} />)
    expect(pageText()).toContain('Ion Popescu is an unaffiliated senator for the Cluj constituency.')
    unmount()
    const after = render(<MemberDetailHero member={{ ...formerDeputy, ...own }} />)
    expect(pageText()).toContain('Ion Popescu was an unaffiliated deputy for the Cluj constituency.')
    after.unmount()
    const minority = render(<MemberDetailHero member={{ ...sittingSenator, ...own, chamber: 'camera', judetSlug: '', judetName: '' }} />)
    expect(pageText()).toContain('Ion Popescu is an unaffiliated deputy for the national minorities.')
    minority.unmount()
    render(<MemberDetailHero member={{ ...formerDeputy, ...own, judetSlug: '', judetName: '' }} />)
    expect(pageText()).toContain('Ion Popescu was an unaffiliated deputy for the national minorities.')
  })

  it('translates the career card of a member in no group', () => {
    const own = { groupId: 'neafiliati-senat', groupName: 'Neafiliati' }
    const { unmount } = render(<MemberOverviewTab member={{ ...sittingSenator, ...own }} />)
    expect(screen.getByText('Unaffiliated')).toBeInTheDocument()
    expect(screen.getByText('Not a member of a parliamentary group')).toBeInTheDocument()
    unmount()
    render(<MemberOverviewTab member={{ ...formerDeputy, ...own }} />)
    expect(screen.getByText('Was not a member of a parliamentary group')).toBeInTheDocument()
  })

  it('translates the career overview and its committee list', () => {
    render(<MemberOverviewTab member={formerDeputy} />)

    expect(screen.getByRole('heading', { name: 'Parliamentary career' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Representation' })).toBeInTheDocument()
    expect(screen.getByText('Former deputy elected for the Cluj constituency')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Parliamentary group' })).toBeInTheDocument()
    expect(screen.getByText('Former member of the parliamentary group')).toBeInTheDocument()
    expect(screen.getAllByText('20 December 2024 – 3 June 2025')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'list of members from Cluj' })).toBeInTheDocument()
    expect(screen.getByText('No committee data is available for this member.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a committee row', () => {
    const member = {
      ...sittingSenator,
      committees: [
        {
          membershipKey: 'k-1',
          role: 'membru',
          isBureau: true,
          joinedDate: '2025-02-01',
          committee: { committeeKey: 'c-1', name: 'Budget', sourceUrl: 'https://www.senat.ro/c/1' },
        },
      ],
    } as unknown as ParliamentMember
    render(<MemberCommitteesSection member={member} />)

    expect(screen.getByRole('heading', { name: 'Committees' })).toBeInTheDocument()
    expect(screen.getByText('The parliamentary committees this member sits on.')).toBeInTheDocument()
    expect(screen.getByText('from 1 February 2025')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Official source' })).toBeInTheDocument()
    expect(screen.getByText('Bureau')).toBeInTheDocument()
    expect(screen.getByText('Member')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the contact tab with and without published details', () => {
    const { unmount } = render(<MemberContactTab member={formerDeputy} />)

    expect(screen.getByRole('heading', { name: 'Contact Ion Popescu' })).toBeInTheDocument()
    expect(screen.getByText(/^When you contact this member, address them as/u)).toHaveTextContent('When you contact this member, address them as Popescu.')
    expect(screen.getByRole('link', { name: "Ion Popescu's official page on the Chamber of Deputies website" })).toHaveAttribute(
      'href',
      'https://www.cdep.ro/profile/7',
    )
    expect(screen.getByText('Parliamentary office')).toBeInTheDocument()
    expect(screen.getByText('The parliamentary office address is not published here.')).toBeInTheDocument()
    expect(screen.getByText('Website')).toBeInTheDocument()
    expect(screen.getByText('Official CV (PDF)')).toBeInTheDocument()
    expect(screen.getByText('Download the official CV (PDF)')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unmount()

    render(<MemberContactTab member={sittingSenator} />)
    expect(screen.getByText(/also check the official website of the/u)).toHaveTextContent(
      'For requests about parliamentary or constituency work, also check the official website of the Romanian Senate.',
    )
    expect(screen.getByText('Contact details')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Chamber of Deputies' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Romanian Senate' })).toHaveLength(2)
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the voting tab, its list and its active filters', () => {
    const vote = {
      voteId: 'v-1',
      chamber: 'camera',
      title: 'Law on public procurement',
      heldAt: '2026-03-20',
      choice: 'nu_a_votat',
      positionStatus: 'resolved',
      tally: { pentru: 150, impotriva: 20 },
    }
    votingHistoryMock.mockReturnValue({
      ...settled({ pages: [{ votes: [vote, { ...vote, voteId: 'v-2', positionStatus: 'conflicting_choice' }], total: 40 }] }),
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
    })
    const search = { from: '2026-01-01', to: '2026-03-31', choice: ['pentru', 'nu_a_votat'], outcome: 'adoptat', session: 'comun' } as unknown as MemberVotesSearch
    render(<MemberVotingTab member={formerDeputy} search={search} />)

    expect(screen.getByRole('heading', { name: 'Voting history' })).toBeInTheDocument()
    expect(screen.getByText(/^Ion Popescu's published votes are listed below/u)).toHaveTextContent(
      "Ion Popescu's published votes are listed below. You can also see the list of votes in the Chamber of Deputies.",
    )
    expect(screen.getByRole('heading', { name: 'Voting activity' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Filters/u })).toBeInTheDocument()
    expect(screen.getByText('Period: 1 Jan 2026 – 31 Mar 2026')).toBeInTheDocument()
    expect(screen.getByText('Vote: For, Did not vote')).toBeInTheDocument()
    expect(screen.getByText('Vote: Majority for')).toBeInTheDocument()
    expect(screen.getByText('Sitting: Joint sitting')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove the Sitting: Joint sitting filter' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeInTheDocument()
    expect(screen.getByText(/^Showing/u)).toHaveTextContent('Showing 2 of 40 votes')
    expect(screen.getByText('Did not vote')).toBeInTheDocument()
    expect(screen.getByText('Conflicting source records')).toBeInTheDocument()
    expect(screen.getAllByText('For')).toHaveLength(2)
    expect(screen.getAllByText('Against')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Load more votes' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the votes filter panel', () => {
    const search = { choice: ['abtinere'] } as unknown as MemberVotesSearch
    render(<MemberVotesFilterSheet open onOpenChange={vi.fn()} search={search} onChange={vi.fn()} onClearAll={vi.fn()} />)

    expect(screen.getByRole('heading', { name: 'Vote filters' })).toBeInTheDocument()
    expect(screen.getByText('1 active filter')).toBeInTheDocument()
    expect(screen.getByText('Time range')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toBeInTheDocument()
    expect(screen.getByText('Vote cast')).toBeInTheDocument()
    expect(screen.getByText('Abstention')).toBeInTheDocument()
    expect(screen.getByText('Vote result')).toBeInTheDocument()
    expect(screen.getByText('Majority against')).toBeInTheDocument()
    expect(screen.getByText('Sitting type')).toBeInTheDocument()
    expect(screen.getByText('Own chamber')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the speeches filter panel and its chips', () => {
    const search = { from: '2026-03-20', to: '2026-03-20', session: 'proprie', q: 'budget' } as unknown as MemberSpeechesSearch
    render(
      <>
        <MemberSpeechesActiveFilters search={search} onChange={vi.fn()} onClearAll={vi.fn()} />
        <MemberSpeechesFilterSheet open onOpenChange={vi.fn()} search={search} onChange={vi.fn()} onClearAll={vi.fn()} />
      </>,
    )

    expect(screen.getByText('Day: 20 Mar 2026')).toBeInTheDocument()
    expect(screen.getByText('Sitting: Own chamber')).toBeInTheDocument()
    expect(screen.getByText('Contains: budget')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Speech filters' })).toBeInTheDocument()
    expect(screen.getByText('3 active filters')).toBeInTheDocument()
    expect(screen.getByLabelText('Search the speeches')).toHaveAttribute('placeholder', 'Search the title, summary and transcript…')
    expect(screen.getByText('Searches the full text of the speech, where a transcript is available.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a speech card', () => {
    const speech = { speechKey: 's-1', chamber: 'senat', sourceUrl: 'https://www.senat.ro/s', sourceUrlKind: 'listing' } as unknown as ParliamentMemberSpeech
    render(<MemberSpeechRecordCard speech={speech} />)

    expect(screen.getByText('Date unavailable')).toBeInTheDocument()
    expect(screen.getByText('Own chamber · Senate')).toBeInTheDocument()
    expect(screen.getByText('(content not available in the summary)')).toBeInTheDocument()
    expect(screen.getByText('Full transcript')).toBeInTheDocument()
    expect(screen.getByText('The full transcript is not available yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Senate transcripts (senat.ro)' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the initiatives, questions and interests tabs', () => {
    initiativesMock.mockReturnValue(
      settled({
        page: 1,
        totalPages: 1,
        total: 1,
        initiatives: [{ initiativeId: 'i-1', title: 'Law on public procurement', registeredAt: '2026-03-04', promulgatedLawNumber: 12, promulgatedLawYear: 2026, status: 'x', billId: 'b-1' }],
      }),
    )
    profileMock.mockReturnValue(
      settled({
        writtenQuestionsTotal: 30,
        writtenQuestions: [
          { questionId: 'q-1', kind: 'question', title: 'Roads', submittedAt: '2026-03-04', status: 'fara_raspuns_inregistrat', sourceUrl: 'https://www.cdep.ro/q/1' },
          { questionId: 'q-2', title: 'Schools', status: 'raspuns', aiMetadata: { issueTypes: [], keywords: [], policyDomains: [] } },
          // A question whose page we have not read: neither answered nor unanswered.
          { questionId: 'q-3', title: 'Bridges', submittedAt: '2026-03-05' },
        ],
        interestDeclarations: [{ declarationId: 'd-1', category: 'Interests', registeredAt: '2026-03-04', fileUrl: 'https://www.cdep.ro/d/1.pdf' }],
      }),
    )
    const { unmount } = render(<MemberInitiativeTab member={formerDeputy} />)
    expect(screen.getByRole('heading', { name: 'Legislative initiatives' })).toBeInTheDocument()
    expect(screen.getByText(/^The list shows each initiative/u)).toBeInTheDocument()
    expect(screen.getByText('Registered 4 March 2026 · Law 12/2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View the bill' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unmount()

    const questions = render(<MemberIntrebariTab member={formerDeputy} />)
    expect(screen.getByRole('heading', { name: 'Questions and interpellations' })).toBeInTheDocument()
    expect(screen.getByText(/^Showing the latest/u)).toHaveTextContent('Showing the latest 3 of 30 recorded questions and interpellations.')
    expect(screen.getByText('Question · Submitted 4 March 2026 · No answer recorded')).toBeInTheDocument()
    expect(screen.getAllByText('Answer received')).toHaveLength(2)
    expect(screen.getByText('Submitted 5 March 2026')).toBeInTheDocument()
    expect(screen.getAllByText('No answer recorded')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Official source' })).toBeInTheDocument()
    expect(screen.getByText('AI-generated summary')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    profileMock.mockReturnValue(settled({ writtenQuestionsTotal: 30, writtenQuestions: [{ questionId: 'q-4', kind: 'political_declaration', title: 'Rivers', submittedAt: '2026-03-06' }], interestDeclarations: [] }))
    questions.rerender(<MemberIntrebariTab member={{ ...formerDeputy, chamber: 'senat' }} />)
    expect(screen.getByText('Political statement · Submitted 6 March 2026')).toBeInTheDocument()
    expect(screen.getByText(/^Showing the latest/u)).toHaveTextContent('Showing the latest 1 of 30 records: questions, interpellations or political statements.')
    expect(screen.getByText(/^The questions and interpellations/u)).toHaveTextContent("The questions and interpellations Ion Popescu put to the institutions responsible, and Ion Popescu's political statements.")
    expect(pageText()).not.toMatch(ROMANIAN)
    questions.unmount()

    profileMock.mockReturnValue(settled({ writtenQuestions: [], interestDeclarations: [{ declarationId: 'd-1', category: 'Interests', registeredAt: '2026-03-04', fileUrl: 'https://www.cdep.ro/d/1.pdf' }] }))
    render(<MemberIntereseTab member={formerDeputy} />)
    expect(screen.getByRole('heading', { name: 'Declarations of interests' })).toBeInTheDocument()
    expect(screen.getByText('Registered 4 March 2026')).toBeInTheDocument()
    expect(screen.getByText('This page lists the declarations published up to 12 June 2025; since then, the Chamber of Deputies and the Senate no longer have to publish them on their websites.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open the declaration' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it("names a national minority's deputy, who has no county, without a gap", () => {
    const minority = { ...formerDeputy, isCurrent: true, mandateEndDate: undefined, mandateEndReason: undefined, groupName: 'UDMR', judetSlug: '', judetName: '' }
    const hero = render(<MemberDetailHero member={minority} />)
    expect(pageText()).toContain('Ion Popescu is a deputy for the national minorities and a member of the UDMR group.')
    hero.rerender(<MemberDetailHero member={{ ...minority, isCurrent: false }} />)
    expect(pageText()).toContain('Ion Popescu was a deputy for the national minorities and a member of the UDMR group.')
    hero.unmount()
    render(<MemberOverviewTab member={minority} />)
    expect(screen.getByText('National minorities')).toBeInTheDocument()
    expect(screen.getByText('Seat given nationally, not in a county')).toBeInTheDocument()
    expect(pageText()).not.toMatch(/constituency for|elected for the constituency/u)
  })

  it('translates the election and portrait tabs', () => {
    const { unmount } = render(<MemberAlegeriTab member={formerDeputy} />)
    expect(screen.getByRole('heading', { name: 'Election result' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Results of the election of 1 December 2024: Chamber of Deputies, Cluj county' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unmount()

    profileMock.mockReturnValue(settled({}))
    const portrait = render(<MemberPortretTab member={formerDeputy} />)
    expect(screen.getByRole('heading', { name: 'Official portrait' })).toBeInTheDocument()
    expect(screen.getByText('The official portrait is not available')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    portrait.unmount()

    profileMock.mockReturnValue(settled({ officialPortraitUrl: 'https://www.cdep.ro/p/7.jpg' }))
    render(<MemberPortretTab member={formerDeputy} />)
    expect(screen.getByAltText('Official portrait of Ion Popescu')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the loading skeleton and the directory row', () => {
    const { unmount } = render(<MemberProfileSkeleton memberId="2:2024:7" activeTab="overview" />)
    expect(screen.getByLabelText("Loading the member's profile")).toBeInTheDocument()
    expect(screen.getByText('Chamber of Deputies')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Parliamentary career' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Representation' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unmount()

    const votes = render(<MemberProfileSkeleton memberId="1:2024:3" activeTab="voturi" />)
    expect(screen.getByText('Romanian Senate')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Voting activity' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    votes.unmount()

    render(<MemberListRow member={formerDeputy} />)
    expect(screen.getByText('Mandate ended')).toBeInTheDocument()
    expect(screen.getByText('Chamber')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })
})

describe("where a chamber's transcripts stop, in English", () => {
  it('names the chamber and both days, with the year of the vote only when it is another one', () => {
    render(
      <TranscriptGapNotes
        gaps={[
          { chamber: 'senat', lastSitting: '2026-11-16', lastVote: '2026-12-21' },
          { chamber: 'camera', lastSitting: '2026-12-16', lastVote: '2027-02-09' },
        ]}
      />,
    )
    expect(screen.getAllByRole('note').map((note) => note.textContent)).toEqual([
      'The newest Senate transcript we have is from 16 November 2026. The Senate has voted since then, most recently on 21 December.',
      'The newest Chamber of Deputies transcript we have is from 16 December 2026. The Chamber has voted since then, most recently on 9 February 2027.',
    ])
  })
})
