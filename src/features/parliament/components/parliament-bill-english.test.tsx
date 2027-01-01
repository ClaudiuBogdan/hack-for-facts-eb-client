/**
 * The bill dossier read in English (`?lang=en`).
 *
 * The suite-wide macro mocks return the Romanian source, so this file swaps in macros that translate through the English
 * catalogue itself (`englishLingui`, shared with the member pages' English test). A string left outside Lingui never
 * reaches the catalogue, so it would still render Romanian here, and a wrapped string whose English entry is missing or
 * still holds the Romanian source would too. The suite's `useLingui` reports `en`, so dates are English as well.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { romanianGuard } from '../test-utils/english-lingui'
import { ParliamentBillDetailSchema, type ParliamentBillDetail } from '@/schemas/parliament'

const lingui = await vi.hoisted(async () => {
  const { englishLingui } = await import('../test-utils/english-lingui')
  // The bill pages' own files win a template call that fits two entries.
  return englishLingui({ own: /^#: src\/features\/parliament\/(components\/(bill-|ai-summary-card)|lib\/(bill-|formatting))/m })
})

vi.mock('@lingui/core/macro', () => ({ t: lingui.t, msg: lingui.t, defineMessage: <T,>(value: T) => value, plural: lingui.plural }))
vi.mock('@lingui/react/macro', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), Trans: lingui.Trans }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, className }: { readonly children?: ReactNode; readonly to: string; readonly className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
// Their own strings are covered where they live; this file pins the bill pages' own.
vi.mock('./parliament-way-back-line', () => ({ ParliamentRecordWayBack: () => null }))
vi.mock('./parliament-to-top-button', () => ({ ParliamentToTopButton: () => null }))
vi.mock('./vote-chamber-vote-card', () => ({ VoteChamberVoteCard: () => null }))
vi.mock('../api/parliament-api-sync', () => ({
  getParliamentVoteSummary: (chamber: string, voteId: string) => ({ chamber, voteId }),
}))

const { BillProfileLayout } = await import('./bill-profile-layout')
const { BillDetailsTab } = await import('./bill-details-tab')
const { BillDocumentsTab } = await import('./bill-documents-tab')
const { BillVotesTab } = await import('./bill-votes-tab')
const { BillStagesTab } = await import('./bill-stages-tab')
const { BillDetailSkeleton } = await import('./bill-detail-skeleton')
const { BillVoteRoleBadge, getVoteTallySubjectNote } = await import('./bill-vote-role-badge')

/** Romanian the page's own words would leave behind if one were not translated, beside the common words. */
const ROMANIAN = romanianGuard([
  'Camera', 'Camere\\w*', 'Cameră', 'Senat(?:ul|ului)?', 'Parlamentul\\w*', 'Parlamentari', 'Comisi\\w*', 'Sursa', 'Surse', 'Vezi', 'Lege', 'Legea', 'Vot', 'Votul', 'Etap\\w*', 'Proiect\\w*', 'Fi[sș]a', 'Descarc\\w*', 'Documente', 'Stadiu', 'Localizare', 'Vizualizare', 'Parcurs', 'Cronologic', 'Procedur(?:a|ă|i|ii|ile|ilor)', 'Caracter', 'Cadru', 'Majoritatea', 'Termene', 'Obiectul', 'Ultima', 'Prima', 'Actualizat', 'Promulgat', 'Respins\\w*', 'Respingerea', 'Retras', 'Clasat', 'Guvern\\w*', 'Avize', 'Ascunde', 'Dezbaterea', 'Diviz\\w*', 'Da', 'Intre', 'Inainte', 'consemnat', 'Rezumat', 'Monitorul',
])

/** Text, placeholders, titles, alt text and accessible names: everything a reader or a screen reader meets. */
function pageText(): string {
  const attributes = [...document.body.querySelectorAll('[placeholder], [title], [aria-label], [alt]')].flatMap((node) =>
    ['placeholder', 'title', 'aria-label', 'alt'].map((name) => node.getAttribute(name) ?? ''),
  )
  return [document.body.textContent ?? '', ...attributes].join(' ')
}

const relatedVote = (voteId: string, overrides: Record<string, unknown> = {}) => ({
  voteId,
  chamber: 'senat',
  title: 'Law on public procurement',
  heldAt: '2026-06-24T00:00:00+03:00',
  outcome: 'adoptat',
  ...overrides,
})

/** A bill with every optional part present. Data values are kept free of Romanian words. */
function fullBill(overrides: Record<string, unknown> = {}): ParliamentBillDetail {
  return ParliamentBillDetailSchema.parse({
    billId: '100',
    number: 'PL-x 100/2026',
    title: 'Law on public procurement',
    billType: 'parlamentar',
    originatingChamber: 'senat',
    currentLocation: 'mediere',
    currentStageLabel: 'In committee',
    nextStageLabel: 'Plenary debate',
    lastUpdatedAt: '2026-06-29T00:00:00+03:00',
    legislatureId: '2026',
    lastEventDescription: 'Report filed',
    objectOfRegulation: 'Sets the rules for tenders.',
    longTitle: 'Law on public procurement',
    initiator: { type: 'parlamentar', memberCount: 1, members: [{ memberId: '2:2024:7', memberName: 'Ion Popescu' }] },
    aiMetadata: {
      summary: 'A short summary.',
      topic: 'Procurement',
      domains: ['economy'],
      keywords: ['tenders'],
      valueClass: 'standard',
      model: 'test-model',
      generatedAt: '2026-06-20T22:53:03Z',
      trustClass: 'derived',
      privacyClass: 'public',
    },
    valueClass: 'standard',
    documents: [
      { documentId: 'd-1', label: 'Initial text', url: 'https://www.senat.ro/d1.pdf', publishedAt: '2026-03-23', chamber: 'senat', versionLabel: 'Version 1' },
    ],
    currentText: { label: 'Adopted text', url: 'https://www.senat.ro/fs.pdf' },
    timeline: [],
    relatedVotes: [relatedVote('senat:1'), relatedVote('senat:2'), relatedVote('senat:3')],
    dossierBillIds: ['100', 'senat:100-2026'],
    // Raw source values: matched to our wording, never printed as they are.
    procedure: { decisionChamber: 'Camera Deputaţilor + Senatul', lawCharacter: 'organic', urgency: true, constitutionalRegime: 'art. 75' },
    sourceLinks: [
      { key: 'cdepProject', label: 'x', url: 'https://www.cdep.ro/p/100' },
      { key: 'senateDetail', label: 'x', url: 'https://www.senat.ro/p/100' },
      { key: 'senateFile', label: 'x', url: 'https://www.senat.ro/f/100' },
      { key: 'senateOpinions', label: 'x', url: 'https://www.senat.ro/o/100' },
    ],
    firstEventAt: '2026-01-15',
    lastEventSource: 'votes',
    sourceCapturedAt: '2026-06-17T08:00:00Z',
    senateCod: 'L100/2026',
    governmentRegistration: 'E 12/2026',
    initiatorClassification: { value: 'parliamentary', method: 'initiators:members' },
    ...overrides,
  })
}

const step = (stepId: string, fields: Record<string, unknown>) => ({ stepId, isMilestone: false, docUrls: [], links: [], sourceBillKey: '100', ...fields })

/**
 * Two records: the Chamber's (`100`) and the Senate's (`senat:100-2026`). Three undated steps give the three interval
 * headings, one Senate-record step under the Chamber's column names its record, and one step carries every link kind.
 */
const STAGES = [
  step('s1', {
    position: 1,
    chamberCode: 'CD',
    date: '2026-03-23',
    description: 'Registered',
    isMilestone: true,
    voteId: 'cdep:1',
    docUrls: ['https://www.cdep.ro/1.pdf', 'https://www.cdep.ro/2.pdf'],
    links: [
      { linkKind: 'committee', targetKey: 'c-1', sourceHref: 'https://www.cdep.ro/c/1', sourceText: 'Budget committee', resolutionStatus: 'linked' },
      { linkKind: 'committee', targetKey: null, sourceHref: 'https://www.cdep.ro/c/2', sourceText: null, resolutionStatus: 'unresolved_registry' },
      { linkKind: 'vote', targetKey: 'cdep:2', sourceHref: 'https://www.cdep.ro/v/2', sourceText: null, resolutionStatus: 'linked' },
      { linkKind: 'act', targetKey: null, sourceHref: 'https://www.cdep.ro/a/1', sourceText: null, resolutionStatus: 'linked' },
      { linkKind: 'mo_issue', targetKey: null, sourceHref: 'https://www.cdep.ro/m/1', sourceText: 'no. 5/2026', resolutionStatus: 'linked' },
      { linkKind: 'stenogram', targetKey: 'sess-1', sourceHref: 'https://www.cdep.ro/s/1', sourceText: null, resolutionStatus: 'linked' },
    ],
  }),
  step('s2', { position: 2, description: 'Committee aviz received' }),
  step('s3', { position: 3, chamberCode: 'SE', date: '2026-06-24', description: 'Sent on' }),
  step('s4', { position: 4, chamberCode: 'PA', date: '2026-06-29', description: 'Signed' }),
  step('s5', { position: 5, chamberCode: 'CD', description: 'Filed away' }),
  step('s6', { sourceBillKey: 'senat:100-2026', position: 0, chamberCode: 'SE', description: 'Received' }),
  step('s7', { sourceBillKey: 'senat:100-2026', position: 1, chamberCode: 'CD', date: '2026-06-24', description: 'Returned' }),
]

/** A bill on its stages tab: promulgated, with a final adoption vote the Senate voted down. */
const stagesBill = () =>
  fullBill({
    timeline: STAGES,
    lawMilestone: { lawNumber: '78', lawYear: 2026 },
    relatedVotes: [relatedVote('senat:9', { linkRole: 'final_adoption', outcome: 'respins' })],
  })

describe('the bill dossier in English', () => {
  it('prints the day of promulgation under the law, or that our steps hold none', () => {
    const hero = (law: object) =>
      render(
        <BillProfileLayout bill={fullBill({ lawMilestone: { lawNumber: '78', lawYear: 2026, ...law } })} activeTab="detalii">
          <span />
        </BillProfileLayout>,
      )
    const dated = hero({ promulgatedAt: '2026-06-26' })
    expect(screen.getByText('Promulgated on 26 June 2026')).toBeInTheDocument()
    dated.unmount()
    const chamber = hero({ promulgatedAt: '2026-08-05', promulgatedAtSource: 'camera' })
    expect(screen.getByText('Promulgated on 5 August 2026, according to the Chamber of Deputies')).toBeInTheDocument()
    chamber.unmount()
    const senate = hero({ promulgatedAt: '2026-08-04', promulgatedAtSource: 'senat' })
    expect(screen.getByText('Promulgated on 4 August 2026, according to the Senate')).toBeInTheDocument()
    senate.unmount()
    const missing = hero({ promulgationDayMissing: true })
    expect(screen.getByText('The promulgation date does not appear in the steps we have from the Chamber of Deputies.')).toBeInTheDocument()
    missing.unmount()
    // The API does not say why there is no day: nothing is printed.
    hero({})
    expect(screen.queryByText(/promulgat/iu)).not.toBeInTheDocument()
  })

  it('translates the hero, its procedure flags and the tab menu', () => {
    render(
      <BillProfileLayout bill={fullBill({ lawMilestone: { lawNumber: '78', lawYear: 2026 } })} activeTab="detalii">
        <span />
      </BillProfileLayout>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Law on public procurement' })).toBeInTheDocument()
    expect(screen.getByText('Parliamentary initiative')).toBeInTheDocument()
    expect(screen.getByText(/^Introduced in the Senate/u)).toHaveTextContent('Introduced in the Senate · PL-x 100/2026')
    expect(screen.getByText('Updated: 29 June 2026')).toBeInTheDocument()
    expect(screen.getByText('Urgent procedure')).toBeInTheDocument()
    expect(screen.getByText('Decision-making chamber: Chamber of Deputies and Senate')).toBeInTheDocument()
    expect(screen.getByText('Organic law')).toBeInTheDocument()
    expect(screen.getByText('Current status')).toBeInTheDocument()
    expect(screen.getByText('Law no. 78/2026')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Bill sections' })).toBeInTheDocument()
    for (const tab of ['Details', 'Stages', 'Documents', 'Votes']) {
      expect(screen.getByRole('link', { name: tab })).toBeInTheDocument()
    }
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the details tab with every part present', () => {
    render(<BillDetailsTab bill={fullBill()} />)

    expect(screen.getByRole('region', { name: 'AI-generated summary' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'AI-generated summary' })).toBeInTheDocument()
    expect(screen.getByText('Topic:')).toBeInTheDocument()
    expect(screen.getByText(/^model test-model/u)).toHaveTextContent('model test-model · summary generated on 21 June 2026')
    expect(screen.getByText('Summary generated automatically by an AI model. It is not an official document and may contain errors — check the official source.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What the bill regulates' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Current status' })).toBeInTheDocument()
    expect(screen.getByText('Current stage')).toBeInTheDocument()
    expect(screen.getByText(/^Latest step:/u)).toHaveTextContent('Latest step: Report filed')
    expect(screen.getByText("The latest step comes from a vote, not from the bill's record.")).toBeInTheDocument()
    expect(screen.getByText(/^Next stage:/u)).toHaveTextContent('Next stage: Plenary debate')
    expect(screen.getByText('Location')).toBeInTheDocument()
    expect(screen.getByText('Mediation committee')).toBeInTheDocument()
    expect(screen.getByText(/^Parliamentary initiative/u)).toHaveTextContent('Parliamentary initiative · Updated 29 June 2026')
    expect(screen.getByText('First stage: 15 January 2026')).toBeInTheDocument()
    expect(screen.getByText(/^This bill has records at both/u)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View all legislative stages' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Initiator' })).toBeInTheDocument()
    expect(screen.getByText('Initiating member')).toBeInTheDocument()
    expect(screen.getByText(/^Our own classification/u)).toHaveTextContent(
      'Our own classification (not a statement by Parliament): Members of Parliament — The list of initiators contains only members of parliament.',
    )
    expect(screen.getByRole('heading', { name: 'Legislative procedure' })).toBeInTheDocument()
    expect(screen.getByText('Decision-making chamber')).toBeInTheDocument()
    expect(screen.getByText('The chamber whose vote is final (art. 75 of the Constitution).')).toBeInTheDocument()
    expect(screen.getByText('Type of law')).toBeInTheDocument()
    expect(screen.getByText('The majority needed to pass it.')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
    expect(screen.getByText('Shorter deadlines than the ordinary procedure.')).toBeInTheDocument()
    expect(screen.getByText('Constitutional basis')).toBeInTheDocument()
    expect(screen.getByText('The constitutional text the procedure follows.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Official sources' })).toBeInTheDocument()
    expect(screen.getByText('The official pages the data above was taken from.')).toBeInTheDocument()
    for (const name of ['Bill record at the Chamber of Deputies', 'Bill record at the Senate', 'Registration record (Senate)', 'Opinions and points of view (Senate)']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument()
    }
    expect(screen.getByText('Senate code: L100/2026 · Government registration: E 12/2026')).toBeInTheDocument()
    expect(screen.getByText('We collected this data on 17 June 2026.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Current version of the bill' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download document' })).toHaveAttribute('href', 'https://www.senat.ro/fs.pdf')
    expect(screen.getByRole('heading', { name: 'Linked votes' })).toBeInTheDocument()
    expect(screen.getByText('The votes in Parliament linked to this bill.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all votes' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('words the law-milestone line in English, not the Romanian copy the mapper keeps in summary', () => {
    render(<BillDetailsTab bill={fullBill({ lawMilestone: { lawNumber: '78', lawYear: 2026 }, summary: 'Devenit Legea nr. 78/2026.' })} />)

    expect(screen.getByText('Became Law no. 78/2026.')).toBeInTheDocument()
    cleanup()
    render(<BillDetailsTab bill={fullBill({ lawMilestone: { lawNumber: '78', lawYear: 2020, actId: '107163' } })} />)
    expect(screen.getByRole('link', { name: 'Law no. 78/2020' }).closest('p')).toHaveTextContent('Became Law no. 78/2020.')
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the details tab when the initiators and the pages are missing', () => {
    render(
      <BillDetailsTab
        bill={fullBill({
          initiator: { type: 'parlamentar' },
          initiatorClassification: { value: 'government' },
          sourceLinks: [],
          procedure: { urgency: false, lawCharacter: 'constitutional', decisionChamber: 'Senatul' },
          relatedVotes: [relatedVote('senat:1')],
        })}
      />,
    )

    expect(screen.getByText("We could not link this bill's initiators to the member profiles in our database.")).toBeInTheDocument()
    expect(screen.getByText(/^Our own classification/u)).toHaveTextContent('Our own classification (not a statement by Parliament): Government.')
    expect(screen.getByText('The source has not recorded a public page for this bill.')).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()
    expect(screen.getByText('Constitutional law')).toBeInTheDocument()
    expect(screen.getByText('Senate', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Vote details' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('counts the initiating members in English and names the first three', () => {
    const members = ['Ana Unu', 'Ion Doi', 'Eva Trei'].map((memberName, i) => ({ memberId: `2:2024:${i}`, memberName }))
    const many = render(<BillDetailsTab bill={fullBill({ initiator: { type: 'parlamentar', memberCount: 107, members } })} />)
    expect(screen.getByText('107 members of Parliament').parentElement).toHaveTextContent('107 members of ParliamentAna Unu, Ion Doi, Eva Trei and 104 others')
    expect(pageText()).not.toMatch(ROMANIAN)
    many.unmount()

    render(<BillDetailsTab bill={fullBill({ initiator: { type: 'parlamentar', memberCount: 4, members } })} />)
    expect(screen.getByText('4 members of Parliament').parentElement).toHaveTextContent('Eva Trei and one other')
  })

  it('names a Government bill and a citizens\' initiative in English on the initiator card', () => {
    // The mapper's own Romanian names, as it writes them into `departmentName`.
    const government = render(
      <BillDetailsTab bill={fullBill({ billType: 'guvern', initiator: { type: 'guvern', departmentName: 'Guvernul României' }, initiatorClassification: { value: 'government' } })} />,
    )
    expect(screen.getByRole('heading', { name: 'Initiator' })).toBeInTheDocument()
    expect(screen.getByText('Government of Romania')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    government.unmount()

    render(<BillDetailsTab bill={fullBill({ billType: 'cetateni', initiator: { type: 'cetateni', departmentName: 'Inițiativă legislativă a cetățenilor' } })} />)
    expect(screen.getByText("Citizens' legislative initiative")).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('names the location in English where the source printed no status, in the hero and the details', () => {
    // What the mapper writes when `statusText` is empty: the Romanian label of the location, flagged.
    const bill = fullBill({ currentLocation: 'camera', currentStageLabel: 'La Camera Deputaților', currentStageLabelIsFallback: true })
    const hero = render(
      <BillProfileLayout bill={bill} activeTab="detalii">
        <span />
      </BillProfileLayout>,
    )
    expect(screen.getByText('Current status')).toBeInTheDocument()
    expect(screen.getByText('In the Chamber of Deputies')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    hero.unmount()

    render(<BillDetailsTab bill={bill} />)
    expect(screen.getByText('Current stage')).toBeInTheDocument()
    expect(screen.getByText('In the Chamber of Deputies')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('prints its own words for a bill title and a step description the source did not serve', () => {
    const steps = [step('s1', { position: 1, chamberCode: 'CD', date: '2026-03-23', description: 'Etapă procedurală', descriptionMissing: true })]
    const hero = render(
      <BillProfileLayout bill={fullBill({ title: '(fără titlu)', titleMissing: true })} activeTab="detalii">
        <span />
      </BillProfileLayout>,
    )
    expect(screen.getByRole('heading', { level: 1, name: '(untitled)' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    hero.unmount()

    render(<BillStagesTab bill={fullBill({ timeline: steps, dossierBillIds: [], relatedVotes: [] })} />)
    expect(screen.getByText('Procedural stage')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the documents and votes tabs, full and empty', () => {
    const documents = render(<BillDocumentsTab bill={fullBill()} />)
    expect(screen.getByRole('heading', { name: 'Documents' })).toBeInTheDocument()
    expect(screen.getByText('23 March 2026 · Senate')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    documents.unmount()

    const noDocuments = render(<BillDocumentsTab bill={fullBill({ documents: [] })} />)
    expect(screen.getByText('No documents have been published for this bill.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    noDocuments.unmount()

    const votes = render(<BillVotesTab bill={fullBill()} />)
    expect(screen.getByRole('heading', { name: 'Linked votes' })).toBeInTheDocument()
    expect(screen.getByText('The votes in Parliament linked to this bill.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    votes.unmount()

    render(<BillVotesTab bill={fullBill({ relatedVotes: [] })} />)
    expect(screen.getByText('There are no votes linked to this bill in the current data.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the chronological stages, the outcome summary and the step links', () => {
    render(<BillStagesTab bill={stagesBill()} view="cronologic" onViewChange={vi.fn()} />)

    expect(screen.getByText('Promulgated as law')).toBeInTheDocument()
    expect(screen.getByText('Law no. 78/2026')).toBeInTheDocument()
    expect(screen.getByText('Final vote in the Senate')).toBeInTheDocument()
    expect(screen.getByText('Rejected · 24 June 2026')).toBeInTheDocument()
    expect(screen.getByText('The procedure continued after this vote — see the stages below.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Legislative passage' })).toBeInTheDocument()
    expect(screen.getByText('View')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'View' })).toBeInTheDocument()
    // The counts are bold elements of their own, so the paragraph is found by its words.
    expect(screen.getByText(/stages over/u)).toHaveTextContent(
      '7 stages over 98 days. The source did not record the date for 3 of them; we show them within the interval the record proves, not at an invented date.',
    )
    expect(screen.getByRole('heading', { name: '29 June 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'After 29 June 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Between 23 March 2026 and 24 June 2026' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Before 24 June 2026' })).toBeInTheDocument()
    expect(screen.getAllByText('Date not recorded by the source — its place in the record is the only evidence')).toHaveLength(3)
    expect(screen.getByText("recorded in the Senate's record")).toBeInTheDocument()
    for (const gutter of ['Chamber', 'Senate', 'Parliament', 'Unknown']) {
      expect(screen.getAllByText(gutter).length).toBeGreaterThan(0)
    }
    expect(screen.getByRole('link', { name: 'Budget committee' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Committee' })).toHaveAttribute('title', 'The source publishes this committee, but it is not in our register')
    expect(screen.getByRole('link', { name: 'Vote' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Act' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Official Gazette no. 5/2026' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Debate' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View the vote' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Document 1' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Document 2' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates a short rail: one stage date and one undated stage', () => {
    const steps = [step('s1', { position: 1, chamberCode: 'CD', date: '2026-03-23', description: 'Registered' }), step('s2', { position: 2, chamberCode: 'CD', description: 'Filed away' })]
    render(<BillStagesTab bill={fullBill({ timeline: steps, dossierBillIds: [], relatedVotes: [] })} />)

    expect(screen.getByText(/stages\./u)).toHaveTextContent(
      '2 stages. The source did not record the date for one of them; we show it within the interval the record proves, not at an invented date.',
    )
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the merged-chambers and separate-chambers views', () => {
    const merged = render(<BillStagesTab bill={stagesBill()} view="camere" onViewChange={vi.fn()} />)
    expect(screen.getByText(/^Both records, set out in the same three columns/u)).toHaveTextContent(
      'Both records, set out in the same three columns. Moments recorded by both appear twice. We have not removed the overlaps: both are official records.',
    )
    for (const column of ['Chamber of Deputies', 'Senate', 'Parliament / Promulgation', 'Stages with no chamber stated']) {
      expect(screen.getByRole('heading', { level: 3, name: column })).toBeInTheDocument()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Opinions & deadlines (1)' }))
    expect(screen.getByRole('button', { name: 'Hide opinions & deadlines (1)' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    merged.unmount()

    render(<BillStagesTab bill={stagesBill()} view="fise" onViewChange={vi.fn()} />)
    expect(screen.getByText(/^Each chamber keeps its own record/u)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Chamber of Deputies record' })).toBeInTheDocument()
    const senateLane = screen.getByRole('heading', { level: 3, name: 'Senate record' }).closest('section')
    expect(senateLane).not.toBeNull()
    expect(within(senateLane as HTMLElement).getByText('Did not go through this stage.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the stages tab of a bill with no recorded stages', () => {
    render(<BillStagesTab bill={fullBill({ relatedVotes: [] })} view="camere" />)
    expect(screen.getByText('No procedural stages are recorded for this bill.')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
  })

  it('translates the vote-role chip, both verdicts and the tally note', () => {
    const rejected = render(<BillVoteRoleBadge chamber="senat" linkRole="final_adoption" outcome="respins" />)
    expect(screen.getByText('Senate')).toBeInTheDocument()
    expect(screen.getByText('Final vote · Rejected')).toBeInTheDocument()
    rejected.unmount()

    const failed = render(<BillVoteRoleBadge chamber="comun" linkRole="final_rejection" outcome="respins" voteSubject="Vot final respingere" />)
    expect(screen.getByText('Joint sitting')).toBeInTheDocument()
    expect(screen.getByText('Final vote · Rejection failed')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    failed.unmount()

    const procedural = render(<BillVoteRoleBadge linkRole="procedural" outcome="adoptat" />)
    expect(screen.getByText('Procedural vote')).toBeInTheDocument()
    procedural.unmount()

    render(<BillVoteRoleBadge linkRole="amendment" outcome="adoptat" />)
    expect(screen.getByText('Amendment')).toBeInTheDocument()
    expect(getVoteTallySubjectNote('final_rejection', 'adoptat')).toBe('“For” = for rejecting the bill')
  })

  it('translates the loading skeleton on each tab', () => {
    const details = render(<BillDetailSkeleton billId="100" activeTab="detalii" />)
    expect(screen.getByLabelText('Loading the bill')).toBeInTheDocument()
    expect(screen.getAllByText('Current status')).toHaveLength(2)
    expect(screen.getByText('Current stage')).toBeInTheDocument()
    expect(screen.getByText('Location')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Initiator' })).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    details.unmount()

    const stages = render(<BillDetailSkeleton billId="100" activeTab="etape" />)
    expect(screen.getByRole('heading', { name: 'Legislative passage' })).toBeInTheDocument()
    expect(screen.getByText('View')).toBeInTheDocument()
    expect(pageText()).not.toMatch(ROMANIAN)
    stages.unmount()

    for (const activeTab of ['documente', 'voturi'] as const) {
      const tab = render(<BillDetailSkeleton billId="100" activeTab={activeTab} />)
      expect(screen.getByLabelText('Loading the bill')).toBeInTheDocument()
      expect(pageText()).not.toMatch(ROMANIAN)
      tab.unmount()
    }
  })
})
