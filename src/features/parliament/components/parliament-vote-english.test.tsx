/**
 * The vote pages read in English (`?lang=en`): the division page, its loading skeleton, the vote cards and rows, and
 * the count-and-pager bar.
 *
 * The suite-wide macro mocks return the Romanian source, so this file swaps in macros that translate through the English
 * catalogue itself (`englishLingui`, shared with the member and bill pages' English tests). A string left outside Lingui
 * never reaches the catalogue, so it would still render Romanian here, and a wrapped string whose English entry is
 * missing or still holds the Romanian source would too. The suite's `useLingui` reports `en`, so dates are English too.
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { romanianGuard } from '../test-utils/english-lingui'
import { ParliamentVoteDetailSchema, type ParliamentVoteDetail, type ParliamentVoteSummary } from '@/schemas/parliament'

const lingui = await vi.hoisted(async () => {
  const { englishLingui } = await import('../test-utils/english-lingui')
  // The vote pages' own files win a template call that fits two entries.
  return englishLingui({ own: /^#: src\/features\/parliament\/(components\/votes?-|lib\/(formatting|vote|votes-filter-state))/m })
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
}))
// Their own strings are covered where they live; the way back shows the record label this page hands it.
vi.mock('./parliament-way-back-line', () => ({
  ParliamentRecordWayBack: ({ record }: { readonly record?: string }) => <p data-testid="record">{record}</p>,
}))
vi.mock('./parliament-to-top-button', () => ({ ParliamentToTopButton: () => null }))
// jsdom lays out no chart; the bars' category labels are what this page writes into it.
vi.mock('@/components/charts/safe-responsive-container', () => ({
  SafeResponsiveContainer: ({ children }: { readonly children?: ReactNode }) => <div>{children}</div>,
}))
vi.mock('recharts', () => ({
  BarChart: ({ data }: { readonly data: ReadonlyArray<{ readonly label: string }> }) => (
    <ul>
      {data.map((row) => (
        <li key={row.label}>{row.label}</li>
      ))}
    </ul>
  ),
  Bar: () => null,
  CartesianGrid: () => null,
  Legend: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}))

const { VoteDetailContent } = await import('./vote-detail-content')
const { VoteDetailSkeleton } = await import('./vote-detail-skeleton')
const { VoteDetailBreadcrumb } = await import('./vote-detail-breadcrumb')
const { VoteIndividualVotesSection } = await import('./vote-individual-votes-section')
const { VotePartyChart } = await import('./vote-party-chart')
const { VoteListRowCard } = await import('./vote-list-row-card')
const { VoteChamberVoteCard } = await import('./vote-chamber-vote-card')
const { VotesListPagination, ParliamentListPaginationNav } = await import('./votes-list-pagination')
const { getOutcomeLabel, getVoteTypeLabel } = await import('../lib/formatting')

/** Romanian the page's own words would leave behind if one were not translated, beside the common words. */
const ROMANIAN = romanianGuard([
  'Camera', 'Camere\\w*', 'Senat(?:ul|ului)?', 'Parlament\\w*', 'Sursa', 'Surse\\w*', 'Vezi', 'Vot', 'Votul', 'Toate', 'Abțineri', 'Abtineri', 'Fără', 'Fara', 'Conflicte', 'Poziți\\w*', 'Listă', 'Lista', 'Filtru', 'Grup\\w*', 'Proiect\\w*', 'Diviz\\w*', 'Neasociat', 'Descarc\\w*', 'Paginare', 'Pagina', 'Prima', 'Ultima', 'Majoritate', 'Egalitate', 'Rezultat\\w*', 'Amendament', 'Procedur\\w*', 'Neclasificat', 'Necunoscut', 'multe',
])

/** Text, placeholders, titles, alt text and accessible names: everything a reader or a screen reader meets. */
function pageText(): string {
  const attributes = [...document.body.querySelectorAll('[placeholder], [title], [aria-label], [alt]')].flatMap((node) =>
    ['placeholder', 'title', 'aria-label', 'alt'].map((name) => node.getAttribute(name) ?? ''),
  )
  return [document.body.textContent ?? '', ...attributes].join(' ')
}

const ballot = (key: string, fields: Record<string, unknown>) => ({
  ballotKey: key,
  memberId: `m-${key}`,
  memberName: `Ion ${key}`,
  groupId: 'g1',
  groupName: 'Group One',
  choice: 'pentru',
  ...fields,
})

/** A division with every optional part: a number, a printed time, a kind, conflicts, an unclear ballot, an unmatched one. */
function fullDetail(overrides: Record<string, unknown> = {}): ParliamentVoteDetail {
  return ParliamentVoteDetailSchema.parse({
    voteId: 'cdep:9',
    chamber: 'camera',
    title: 'Law on public procurement',
    voteSubject: 'Final vote',
    kind: 'legislative',
    heldAt: '2026-06-29T00:00:00+03:00',
    heldAtSourceText: '29.06.2026 12:30',
    voteType: 'deschis',
    outcome: 'respins',
    // The mapper's Romanian copy: the hero words the outcome itself, in the page's language.
    outcomeLabel: 'x',
    tally: { pentru: 7, impotriva: 49, abtinere: 44, nuAVotat: 3 },
    divisionNumber: 9,
    sourceUrl: 'https://www.cdep.ro/v/9',
    billLinks: [{ billId: '100', billNumber: 'PL-x 100/2026', billTitle: 'Law on public procurement', role: 'final_adoption' }],
    groupBreakdown: [
      { groupId: 'g1', groupName: 'Group One', pentru: 5, impotriva: 30, conflicting: 1, unknown: 1 },
      { groupId: 'g2', groupName: 'Group Two', pentru: 2, impotriva: 19 },
    ],
    memberVotes: [
      ballot('a', { choice: 'pentru' }),
      ballot('b', { choice: 'impotriva', groupId: 'g2', groupName: 'Group Two' }),
      ballot('c', { choice: 'abtinere' }),
      ballot('d', { choice: 'nu_a_votat' }),
      ballot('e', { choice: undefined, positionStatus: 'conflicting_choice', observationCount: 2, observedChoices: ['pentru', 'impotriva'] }),
      ballot('f', { choice: undefined, positionStatus: 'unknown_marker' }),
      ballot('g', { memberId: undefined, choice: 'pentru' }),
    ],
    resolutionStatus: 'resolved',
    ...overrides,
  })
}

const summary = (overrides: Record<string, unknown> = {}): ParliamentVoteSummary => ({
  voteId: 'senat:1',
  chamber: 'senat',
  title: 'Law on public procurement',
  heldAt: '2026-06-24T00:00:00+03:00',
  voteType: 'deschis',
  outcome: 'adoptat',
  outcomeLabel: 'x',
  tally: { pentru: 60, impotriva: 20, abtinere: 5, nuAVotat: 2 },
  ...overrides,
})

describe('the vote pages in English', () => {
  it('translates the division page: hero, way back, bill links, source, chart and the individual votes', async () => {
    const user = userEvent.setup()
    render(<VoteDetailContent detail={fullDetail()} groupColors={{}} memberJudete={{}} />)

    expect(screen.getByTestId('record')).toHaveTextContent('Vote of 29 June 2026')
    expect(screen.getByRole('heading', { level: 1, name: 'Law on public procurement' })).toBeInTheDocument()
    expect(screen.getByText('29 June 2026, at 12:30')).toBeInTheDocument()
    expect(screen.getAllByText('For').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Against').length).toBeGreaterThan(0)
    expect(screen.getByText('More votes against than for')).toBeInTheDocument()
    expect(screen.getByText('Vote linked to the bill')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Official source of the vote' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Votes by parliamentary group' })).toBeInTheDocument()
    expect(screen.getByText(/^Positions without a recorded choice/u)).toHaveTextContent(
      'Positions without a recorded choice: 1 with conflicting records · 1 unclear. They count towards participation but are excluded from the “For” and “Against” bars.',
    )
    expect(screen.getByText('For (7)')).toBeInTheDocument()
    expect(screen.getByText('Against (49)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download the results' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Individual votes by group' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'List by group' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Parliamentary group filter' })).toBeInTheDocument()
    for (const name of ['All (7)', 'Votes for (2)', 'Votes against (1)', 'Abstentions (1)', 'Did not vote (1)', 'Source conflicts (1)', 'Unclear positions (1)']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument()
    }
    expect(pageText()).not.toMatch(ROMANIAN)

    // One list of members, the mixed tab naming each choice; the unmatched ballot says so.
    await user.click(screen.getByRole('button', { name: 'List by member' }))
    expect(screen.getByText('Not matched to a profile')).toBeInTheDocument()
    expect(screen.getByTitle('We could not match the vote to a member (Ion g)')).toBeInTheDocument()
    expect(screen.getByText('Conflicting source records')).toBeInTheDocument()
    expect(screen.getByText('Unclear position')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('prints its own words for a title, a group and a member name the source did not serve', async () => {
    const user = userEvent.setup()
    // What the mapper writes for a missing value: its Romanian placeholder, flagged.
    const missing = { memberId: undefined, memberName: 'Necunoscut', memberNameMissing: true, groupId: 'g3', groupName: 'Necunoscut', groupNameMissing: true }
    render(
      <VoteDetailContent
        detail={fullDetail({
          title: '(fără titlu)',
          titleMissing: true,
          groupBreakdown: [
            { groupId: 'g1', groupName: 'Group One', pentru: 5, impotriva: 30 },
            { groupId: 'g3', groupName: 'Necunoscut', groupNameMissing: true, pentru: 0, impotriva: 1 },
          ],
          memberVotes: [ballot('a', { choice: 'pentru' }), ballot('n', { ...missing, choice: 'impotriva' })],
        })}
        groupColors={{}}
        memberJudete={{}}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: '(untitled)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Unknown \(1\)/u })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)

    await user.click(screen.getByRole('button', { name: 'List by member' }))
    expect(screen.getByTitle('We could not match the vote to a member (Unknown)')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('prints its own words for an untitled vote on the cards', () => {
    const row = render(<VoteListRowCard vote={summary({ title: '(fără titlu)', titleMissing: true })} />)
    expect(screen.getByRole('heading', { name: '(untitled)' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    row.unmount()

    render(<VoteChamberVoteCard vote={summary({ title: '(fără titlu)', titleMissing: true })} />)
    expect(screen.getAllByText('(untitled)').length).toBeGreaterThan(0)
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the bill states and the one-line conflict notice', () => {
    const conflict = render(
      <VoteDetailContent
        detail={fullDetail({ billLinks: [], resolutionStatus: 'conflict', divisionNumber: undefined, groupBreakdown: [{ groupId: 'g1', groupName: 'Group One', pentru: 5, impotriva: 30, conflicting: 2 }] })}
        groupColors={{}}
        memberJudete={{}}
      />,
    )
    expect(screen.getByTestId('record')).toHaveTextContent('Vote of 29 June 2026')
    expect(screen.getByText('Bill not confirmed')).toBeInTheDocument()
    expect(screen.getByText('The sources point to more than one bill for this vote, so none of them is shown as the right one.')).toBeInTheDocument()
    expect(screen.getByText(/^Positions without a recorded choice/u)).toHaveTextContent(
      'Positions without a recorded choice: 2 with conflicting records. They count towards participation but are excluded from the “For” and “Against” bars.',
    )
    expect(pageText()).not.toMatch(ROMANIAN)
    conflict.unmount()

    const unresolved = render(
      <VoteDetailContent detail={fullDetail({ billLinks: [], resolutionStatus: 'unresolved', divisionNumber: undefined, heldAt: null })} groupColors={{}} memberJudete={{}} />,
    )
    expect(screen.getByTestId('record')).toHaveTextContent(/^Vote$/u)
    expect(screen.getByText('No linked bill')).toBeInTheDocument()
    expect(screen.getByText('There is not enough evidence to link this vote to a bill. This does not mean the vote had none.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unresolved.unmount()

    render(<VoteDetailContent detail={fullDetail({ billLinks: [], relatedBillId: '100', outcome: 'egalitate' })} groupColors={{}} memberJudete={{}} />)
    expect(screen.getByText('Vote linked to the bill')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View the bill' })).toBeInTheDocument()
    expect(screen.getByText('Equal numbers of votes for and against')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a division linked to two bills, one with no reference to show', () => {
    render(
      <VoteDetailContent
        detail={fullDetail({ outcome: 'adoptat', billLinks: [{ billId: '100', billNumber: 'PL-x 100/2026' }, { billId: '101' }] })}
        groupColors={{}}
        memberJudete={{}}
      />,
    )
    expect(screen.getByText('Vote linked to several bills')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View the bill' })).toBeInTheDocument()
    expect(screen.getByText('More votes for than against')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates an empty tab, a choice tab grouped by party, and a chart with no group data', () => {
    const empty = render(
      <VoteIndividualVotesSection detail={fullDetail({ memberVotes: [ballot('a', {})] })} groupColors={{}} memberJudete={{}} activeTab="abtinere" onActiveTabChange={vi.fn()} />,
    )
    expect(screen.getByText('There are no members in this category.')).toBeInTheDocument()
    expect(screen.getByText(/^Group totals may differ/u)).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    empty.unmount()

    const grouped = render(<VoteIndividualVotesSection detail={fullDetail()} groupColors={{}} memberJudete={{}} activeTab="pentru" onActiveTabChange={vi.fn()} />)
    expect(screen.getByText(/^The source reports conflicting choices for 1 position\. It counts/u)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Group One (2)' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    grouped.unmount()

    const marked = fullDetail({ tallyMismatch: true, tally: { pentru: 3, impotriva: 2, abtinere: 0, nuAVotat: 0 }, memberVotes: [ballot('a', {}), ballot('b', {})] })
    const unmatched = render(<VoteIndividualVotesSection detail={marked} groupColors={{}} memberJudete={{}} />)
    expect(
      screen.getByText('The list of names does not match the published result of the vote: the list has 2 votes for, the published result has 3; the list has 0 votes against, the published result has 2.'),
    ).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unmatched.unmount()

    render(<VotePartyChart groups={[]} groupColors={{}} pentruTotal={0} impotrivaTotal={0} />)
    expect(screen.getByRole('heading', { name: 'Votes by parliamentary group' })).toBeInTheDocument()
    expect(screen.getByText('No group data is available for this division.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the loading skeleton', () => {
    render(<VoteDetailSkeleton chamber="senat" />)
    expect(screen.getByLabelText('Loading the vote')).toBeInTheDocument()
    expect(screen.getByText('For')).toBeInTheDocument()
    expect(screen.getByText('Against')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Votes by parliamentary group' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Individual votes by group' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the breadcrumb for each assembly, loading and loaded', () => {
    const camera = render(<VoteDetailBreadcrumb chamber="camera" divisionLabel="Vote of 29 June 2026" />)
    const nav = screen.getByRole('navigation', { name: 'You are here' })
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual(['Parliament', 'Votes', 'Votes in the Chamber of Deputies'])
    expect(pageText()).not.toMatch(ROMANIAN)
    camera.unmount()

    const senate = render(<VoteDetailBreadcrumb chamber="senat" />)
    expect(screen.getByRole('link', { name: 'Votes in the Senate' })).toBeInTheDocument()
    expect(screen.getByText('Loading')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    senate.unmount()

    render(<VoteDetailBreadcrumb chamber="comun" divisionLabel="Vote of 29 June 2026" />)
    expect(screen.getByRole('link', { name: 'Votes in joint sittings' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a vote row and a vote card, with the kind, the counts and the outcome', () => {
    const row = render(<VoteListRowCard vote={summary({ kind: 'amendment', divisionNumber: 4 })} showChamber />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('aria-label', 'Law on public procurement — Senate — Amendment — 24 June 2026 — For 60, Against 20 — Majority for')
    expect(screen.getByText('Senate')).toBeInTheDocument()
    expect(screen.getByText('Majority for')).toBeInTheDocument()
    for (const term of ['For', 'Against', 'Abstentions', 'Did not vote']) {
      expect(screen.getByText(term, { selector: 'dt' })).toBeInTheDocument()
    }
    expect(pageText()).not.toMatch(ROMANIAN)
    row.unmount()

    const unclassified = render(<VoteListRowCard vote={summary({ kind: 'unclassified', heldAt: null, outcome: 'necunoscut' })} />)
    expect(screen.getByText('Unclassified')).toBeInTheDocument()
    expect(screen.getByText('Result not published')).toBeInTheDocument()
    expect(screen.getByText('No published date')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    unclassified.unmount()

    const card = render(<VoteChamberVoteCard vote={summary({ kind: 'legislative', outcome: 'egalitate' })} />)
    expect(screen.getByRole('link')).toHaveAttribute('aria-label', 'Law on public procurement — Senate — 24 June 2026 — For 60, Against 20 — Tie')
    expect(screen.getByText('Bill')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    card.unmount()

    render(<VoteChamberVoteCard vote={summary({ chamber: 'comun' })} billContext={{ linkRole: 'final_adoption' }} />)
    expect(screen.getByText('The source did not record what the vote was on')).toBeInTheDocument()
    expect(screen.getByText('For')).toBeInTheDocument()
    expect(screen.getByText('Against')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the count-and-pager bar and the pager on its own', () => {
    const bar = render(<VotesListPagination page={2} totalPages={5} total={48} onPageChange={vi.fn()} />)
    expect(screen.getByText(/results/u)).toHaveTextContent('48 results (page 2 of 5)')
    const nav = screen.getByRole('navigation', { name: 'Votes pagination' })
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      expect(within(nav).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(pageText()).not.toMatch(ROMANIAN)
    bar.unmount()

    render(<ParliamentListPaginationNav page={1} totalPages={3} onPageChange={vi.fn()} />)
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the vote helpers', () => {
    expect(getVoteTypeLabel('deschis')).toBe('Open vote')
    expect(getVoteTypeLabel('secret')).toBe('Secret vote')
    expect(['adoptat', 'respins', 'egalitate', 'necunoscut'].map((outcome) => getOutcomeLabel(outcome as 'adoptat'))).toEqual([
      'Majority for',
      'Majority against',
      'Tie',
      'Result not published',
    ])
  })
})
