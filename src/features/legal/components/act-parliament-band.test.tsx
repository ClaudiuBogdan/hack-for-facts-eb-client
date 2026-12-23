import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { LegalActFinalVote, LegalActParliament } from '@/schemas/legal-act-parliament'

vi.mock('../api/legal-act-parliament-api', () => ({ fetchLegalActParliament: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, ...props }: { readonly children: ReactNode; readonly to: string; readonly params: Record<string, string> }) => (
    <a href={Object.entries(params).reduce((path, [key, value]) => path.replace(`$${key}`, value), to)} {...props}>
      {children}
    </a>
  ),
}))

import { fetchLegalActParliament } from '../api/legal-act-parliament-api'
import { ActParliamentBand } from './act-parliament-band'

const fetchMock = vi.mocked(fetchLegalActParliament)
const BILL = { billKey: '22591', title: 'Proiect de Lege privind plata pensiilor private', numbers: ['PL-x 320/2025', 'L214/2025'] }
const vote = (over: Partial<LegalActFinalVote> = {}): LegalActFinalVote => ({ voteKey: 'cdep:35779', chamber: 'camera', date: '2025-10-15', motion: 'adoption', tally: { for: 178, against: 64, abstained: 22, notVoted: 31 }, ...over })
const show = (data: LegalActParliament | null) => {
  fetchMock.mockResolvedValue(data)
  return render(<ActParliamentBand actId="167442" />, { queryClient: createTestQueryClient() })
}

describe('a law’s way through Parliament', () => {
  beforeEach(() => {
    fetchMock.mockReset()
  })

  it('links the bill and each final vote, with the figures in words', async () => {
    show({ bills: [BILL], votes: [vote({ voteKey: 'senat:A', chamber: 'senat', date: '2025-09-29', tally: { for: 82, against: 34, abstained: 2, notVoted: 1 } }), vote()] })
    expect(await screen.findByRole('button', { name: /^Parcursul în Parlament 1 proiect, 2 voturi finale/ })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: BILL.title })).toHaveAttribute('href', '/parlament/proiecte/22591')
    expect(screen.getByText('PL-x 320/2025, L214/2025')).toBeInTheDocument()
    const senate = screen.getByRole('link', { name: 'Vot final, Senat' })
    expect(senate).toHaveAttribute('href', '/parlament/voturi/senat/senat:A')
    expect(senate.closest('li')).toHaveTextContent('82 pentru, 34 împotrivă, 2 abțineri, 1 nu a votat')
    expect(screen.getByRole('link', { name: 'Vot final, Camera Deputaților' })).toHaveAttribute('href', '/parlament/voturi/camera/cdep:35779')
  })

  it('tells two final votes of one chamber apart by their date, for a screen reader too', async () => {
    show({ bills: [BILL], votes: [vote({ voteKey: 'cdep:1', date: '2025-10-15' }), vote({ voteKey: 'cdep:2', date: '2025-12-23' })] })
    const links = await screen.findAllByRole('link', { name: 'Vot final, Camera Deputaților' })
    expect(links[0]).toHaveAccessibleDescription('October 15, 2025')
    expect(links[1]).toHaveAccessibleDescription('December 23, 2025')
  })

  it('announces no verdict: the counts do not say whether the bill passed', async () => {
    show({ bills: [BILL], votes: [vote()] })
    await screen.findByRole('link', { name: BILL.title })
    expect(screen.queryByText(/adoptat|respins/i)).not.toBeInTheDocument()
  })

  it('says what „pentru" meant in a vote to reject the bill, and does not colour it as support', async () => {
    const { container } = show({ bills: [BILL], votes: [vote({ motion: 'rejection' }), vote({ voteKey: 'cdep:2' })] })
    const row = (await screen.findByRole('link', { name: 'Vot final pentru respingere, Camera Deputaților' })).closest('li') as HTMLElement
    expect(row).toHaveTextContent('„Pentru” a însemnat aici pentru respingerea proiectului.')
    expect(row.querySelector('.bg-parliament-commons')).toBeNull()
    expect(container.querySelectorAll('.bg-parliament-commons')).toHaveLength(1)
  })

  it('gives only the figures of a vote whose question is not clear', async () => {
    const { container } = show({ bills: [BILL], votes: [vote({ motion: 'unclear' })] })
    const row = (await screen.findByRole('link', { name: 'Vot final, Camera Deputaților' })).closest('li') as HTMLElement
    expect(row).toHaveTextContent('178 pentru, 64 împotrivă')
    expect(row).not.toHaveTextContent('respingere')
    expect(container.querySelector('[data-vote-bar]')).toBeNull()
  })

  it('says it has no final vote rather than that there was none, and always that the votes are not complete', async () => {
    show({ bills: [BILL], votes: [] })
    expect(await screen.findByText('Nu avem un vot final legat de această lege.')).toBeInTheDocument()
    expect(screen.getByText(/^Voturile nu sunt complete/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Parcursul în Parlament 1 proiect(?!,)/ })).toBeInTheDocument()
  })

  it('keeps a vote with no published counts, with neither figures nor bar', async () => {
    show({ bills: [BILL], votes: [vote({ tally: null })] })
    const row = (await screen.findByRole('link', { name: 'Vot final, Camera Deputaților' })).closest('li') as HTMLElement
    expect(row).toHaveTextContent('Cifrele votului nu sunt publicate.')
    expect(within(row).queryByText(/pentru,/)).not.toBeInTheDocument()
    expect(row.querySelector('[data-vote-bar]')).toBeNull()
  })

  it('never calls one of several bills the law’s own: the chambers’ sites link them all', async () => {
    show({ bills: [1, 2].map((n) => ({ ...BILL, billKey: String(n), title: `Proiect ${n}` })), votes: [] })
    expect(await screen.findByText('Site-urile Camerelor leagă 2 proiecte de această lege.')).toBeInTheDocument()
    expect(screen.queryByText(/^Proiectul din care a venit legea/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Proiectele legate de această lege și voturile finale găsite pentru ele/ })).toBeInTheDocument()
  })

  it.each([
    ['for an act with no bill', () => fetchMock.mockResolvedValue(null)],
    ['when the read fails', () => fetchMock.mockRejectedValue(new Error('down'))],
  ])('draws nothing %s', async (_, answer) => {
    answer()
    const queryClient = createTestQueryClient()
    const { container } = render(<ActParliamentBand actId="1" />, { queryClient })
    await waitFor(() => expect(queryClient.getQueryState(['legal', 'act-parliament', '1'])?.status).toMatch(/success|error/))
    expect(container.querySelector('section')).toBeNull()
  })

  it('folds away like the record’s other rows', async () => {
    show({ bills: [BILL], votes: [vote()] })
    fireEvent.click(await screen.findByRole('button', { name: /^Parcursul în Parlament/ }))
    expect(screen.queryByRole('link', { name: BILL.title })).not.toBeInTheDocument()
  })
})
