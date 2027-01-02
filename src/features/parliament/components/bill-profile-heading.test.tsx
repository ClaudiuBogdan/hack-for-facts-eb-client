import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className }: { readonly children: ReactNode; readonly className?: string }) => <a className={className}>{children}</a>,
}))

const { fetchParliamentBillDetailMock } = await import('../api/parliament-api.mock')
const { ParliamentRecordWayBack } = await import('./parliament-way-back-line')
const { BillDetailHero } = await import('./bill-detail-hero')

/**
 * The page's one H1 is the bill's own title, not the section's name: every bill page had led with "Proiecte
 * legislative", the same heading as every other bill (gsc-duplicates-20261207). The section's name stays on screen, in
 * the way back (owner, 9 Dec 2026).
 */
describe('a bill page’s heading', () => {
  it('is the bill’s own title, once', async () => {
    const bill = await fetchParliamentBillDetailMock('pl-x-2026-buget')
    if (!bill) throw new Error('fixture missing')
    render(
      <>
        <ParliamentRecordWayBack container="" section="proiecte" record={bill.number} />
        <BillDetailHero bill={bill} />
      </>,
    )
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent(bill.title)
    expect(screen.getByRole('navigation', { name: 'Ești aici' })).toHaveTextContent(`Proiecte/${bill.number}`)
  })

  it('stands over the bill’s own numbers, never over a chamber guessed from them', async () => {
    const bill = await fetchParliamentBillDetailMock('pl-x-2026-buget')
    if (!bill) throw new Error('fixture missing')
    const { rerender } = render(<BillDetailHero bill={{ ...bill, references: ['PL-x 518/2026', 'L297/2026'] }} />)
    expect(screen.getByText('PL-x 518/2026 · L297/2026')).toBeInTheDocument()
    expect(screen.queryByText(/Inițiat în/u)).not.toBeInTheDocument()
    rerender(<BillDetailHero bill={{ ...bill, references: undefined }} />)
    expect(screen.getByText(bill.number)).toBeInTheDocument()
  })
})
