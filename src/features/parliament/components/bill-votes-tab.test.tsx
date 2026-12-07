import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ParliamentBillDetail } from '@/schemas/parliament'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { readonly children: ReactNode; readonly className?: string }) => <a className={className}>{children}</a>,
}))
// The browser-only summary cache, empty: as on a page the server rendered from its own read, then hydrated.
vi.mock('../api/parliament-api-sync', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/parliament-api-sync')>()),
  getParliamentVoteSummary: () => undefined,
}))

const { BillVotesTab } = await import('./bill-votes-tab')

describe('a bill’s votes tab (gsc-duplicates-20261207)', () => {
  it('draws a related vote from the summary the record carries, with no browser cache behind it', () => {
    const bill = {
      relatedVotes: [
        {
          voteId: 'cdep:29892',
          chamber: 'camera',
          title: 'Proiect de Lege pentru aprobarea OUG nr.21/2012',
          heldAt: '2022-05-04T00:00:00.000Z',
          outcome: 'adoptat',
          summary: {
            voteId: 'cdep:29892',
            chamber: 'camera',
            title: 'Proiect de Lege pentru aprobarea OUG nr.21/2012',
            heldAt: '2022-05-04T00:00:00.000Z',
            voteType: 'deschis',
            outcome: 'adoptat',
            outcomeLabel: 'Adoptat',
            tally: { pentru: 275, impotriva: 0, abtinere: 1, nuAVotat: 1 },
            divisionNumber: 3629,
          },
        },
      ],
    } as unknown as ParliamentBillDetail
    render(<BillVotesTab bill={bill} />)
    expect(screen.getAllByText(/275/u).length).toBeGreaterThan(0)
  })
})

describe('a bill’s overview (gsc-duplicates-20261207, Codex review round 2)', () => {
  it('draws its related votes from the summaries the record carries, with no browser cache behind them', async () => {
    const { fetchParliamentBillDetailMock } = await import('../api/parliament-api.mock')
    const { BillDetailsTab } = await import('./bill-details-tab')
    const fixture = await fetchParliamentBillDetailMock('pl-x-2026-buget')
    if (!fixture) throw new Error('fixture missing')
    const [first] = fixture.relatedVotes
    if (!first) throw new Error('fixture has no related vote')
    const bill = {
      ...fixture,
      relatedVotes: [
        {
          ...first,
          summary: {
            voteId: first.voteId,
            chamber: first.chamber,
            title: first.title,
            heldAt: first.heldAt,
            voteType: 'deschis',
            outcome: 'adoptat',
            outcomeLabel: 'Adoptat',
            tally: { pentru: 247, impotriva: 12, abtinere: 3, nuAVotat: 4 },
            divisionNumber: 4101,
          },
        },
      ],
    } as unknown as ParliamentBillDetail
    render(<BillDetailsTab bill={bill} />)
    expect(screen.getAllByText(/247/u).length).toBeGreaterThan(0)
  })
})
