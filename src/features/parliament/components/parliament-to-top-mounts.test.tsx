import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentBillDetail, ParliamentMember, ParliamentVoteDetail } from '@/schemas/parliament'
import { BillProfileLayout } from './bill-profile-layout'
import { MemberProfileLayout } from './member-profile-layout'
import { ParliamentAgendaDetailPage } from './parliament-agenda-detail-page'
import { ParliamentListsLayout } from './parliament-lists-layout'
import { VoteDetailContent } from './vote-detail-content'

/**
 * The way back to the top (owner, 10 Dec 2026) on the pages whose frames have no page test of their own: the six
 * lists' layout, the bill and member layouts (every tab), the vote page and the agenda day. Each frame's own parts
 * are drawn as stubs; the button is the real one. The main page, the sitting, the speech, the group and the committee
 * pages assert it in their own tests.
 */

vi.mock('./parliament-section-bar', () => ({ ParliamentSectionBar: () => null }))
vi.mock('./parliament-way-back-line', () => ({ ParliamentRecordWayBack: () => null }))
vi.mock('./bill-detail-hero', () => ({ BillDetailHero: () => <h1 tabIndex={-1}>PL 1/2026</h1> }))
vi.mock('./bill-detail-tab-nav', () => ({ BillDetailTabNav: () => null }))
vi.mock('./member-detail-hero', () => ({ MemberDetailHero: () => <h1 tabIndex={-1}>Ana Nord</h1> }))
vi.mock('./member-detail-sidebar', () => ({ MemberDetailSidebar: () => null }))
vi.mock('./vote-detail-hero', () => ({ VoteDetailHero: () => <h1 tabIndex={-1}>Divizare 12</h1> }))
vi.mock('./vote-party-chart', () => ({ VotePartyChart: () => null }))
vi.mock('./vote-individual-votes-section', () => ({ VoteIndividualVotesSection: () => null }))
vi.mock('./parliament-shell', () => ({
  ParliamentShell: ({ children }: { readonly children: ReactNode }) => (
    <div>
      <h1>Parlamentul României</h1>
      {children}
    </div>
  ),
}))
vi.mock('./parliament-page-frame', () => ({ ParliamentBackLink: () => null }))
vi.mock('./agenda-item-row', () => ({ AgendaItemRow: () => null }))
vi.mock('./agenda-dossier-header', () => ({
  AGENDA_TITLE_ID: 'agenda-day-title',
  AgendaDossierHeader: () => (
    <h1 id="agenda-day-title" tabIndex={-1}>
      10 decembrie 2026
    </h1>
  ),
}))
vi.mock('../hooks/use-parliament-data', () => ({
  useParliamentAgenda: () => ({ data: { agenda: {}, items: [] }, isLoading: false, isError: false }),
}))

function setScrollY(value: number) {
  Object.defineProperty(window, 'scrollY', { writable: true, configurable: true, value })
}

const toTop = () => screen.getByRole('button', { name: 'Înapoi sus' })

beforeEach(() => {
  window.scrollTo = vi.fn()
  setScrollY(2000)
})
afterEach(() => setScrollY(0))

describe('the way back to the top is mounted', () => {
  it('once on the six lists, in their layout', () => {
    render(
      <ParliamentListsLayout>
        <h1 tabIndex={-1}>Voturi</h1>
      </ParliamentListsLayout>,
    )
    expect(screen.getAllByRole('button', { name: 'Înapoi sus' })).toHaveLength(1)
  })

  it('on a bill, in the layout every tab shares', () => {
    const bill = { billId: 'b1', number: 'PL 1/2026' } as unknown as ParliamentBillDetail
    render(
      <BillProfileLayout bill={bill} activeTab="detalii">
        <p>Detalii</p>
      </BillProfileLayout>,
    )
    expect(toTop()).toBeInTheDocument()
  })

  it('on a member, in the layout every tab shares', () => {
    const member = { memberId: 'm1', firstName: 'Ana', lastName: 'Nord' } as unknown as ParliamentMember
    render(
      <MemberProfileLayout member={member} activeTab="overview">
        <p>Prezentare</p>
      </MemberProfileLayout>,
    )
    expect(toTop()).toBeInTheDocument()
  })

  it('on a vote', () => {
    const detail = {
      voteId: 'v1',
      divisionNumber: 12,
      billLinks: [],
      resolutionStatus: 'unresolved',
      groupBreakdown: [],
      tally: { pentru: 0, impotriva: 0 },
    } as unknown as ParliamentVoteDetail
    render(<VoteDetailContent detail={detail} groupColors={{}} memberJudete={{}} />)
    expect(toTop()).toBeInTheDocument()
  })

  it("on an agenda day, leading to the day's own h1 and not the old shell's", () => {
    render(<ParliamentAgendaDetailPage agendaKey="cdep:2026-12-10" />)
    expect(toTop()).toBeInTheDocument()
    toTop().click()
    expect(screen.getByRole('heading', { level: 1, name: '10 decembrie 2026' })).toHaveFocus()
  })
})
