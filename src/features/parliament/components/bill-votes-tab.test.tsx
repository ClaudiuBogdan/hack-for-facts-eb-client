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
