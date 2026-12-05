import type { ReactNode } from 'react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { TransfersDetail } from '@/features/challenges/components/analysis/entity-transfers-lines'
import { render, screen } from '@/test/test-utils'

const { GroupSumNote } = await import('./group-sum-note')

const TOTALS = { expenses: 23_610_000_000, expenseTransfers: 1_480_000_000, currentTransfers: 1_000_000_000, capitalTransfers: 480_000_000, income: 23_620_000_000, incomeTransfers: 0 }
const detail = <TransfersDetail totals={TOTALS} filtered="1,49 mld. RON" whole="10 mil. RON" money={(value) => `${String(value)} RON`} />

function renderNote(transfersDetail?: ReactNode) {
  return render(<GroupSumNote memberCount={7} transfersDetail={transfersDetail} />)
}

describe('GroupSumNote', () => {
  it('opens on a click with the plain-sum explanation, and no longer names the transfers’ amount', async () => {
    renderNote()

    await userEvent.click(screen.getByRole('button', { name: 'Despre suma grupului și transferuri' }))

    const note = await screen.findByTestId('entity-group-note')
    expect(note).toHaveTextContent('Sumele adună rapoartele celor 7 instituții, așa cum apar pe paginile lor.')
    expect(note).toHaveTextContent('Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați.')
    expect(note).not.toHaveTextContent('Transferurile către instituții publice sunt incluse')
    expect(screen.queryByTestId('explainer-transfers-detail')).not.toBeInTheDocument()
  })

  it('shows the transfers’ detail inside the note when it is given', async () => {
    renderNote(detail)

    await userEvent.click(screen.getByRole('button', { name: 'Despre suma grupului și transferuri' }))

    const note = await screen.findByTestId('entity-group-note')
    expect(note).toContainElement(screen.getByTestId('explainer-transfers-detail'))
    expect(screen.getByTestId('explainer-transfers-detail')).toHaveTextContent('51.01 (curente, 1000000000 RON) și 51.02 (de capital, 480000000 RON)')
    expect(note).toHaveTextContent('Sumele adună rapoartele celor 7 instituții')
  })

  it('opens on Enter and closes on Escape', async () => {
    const user = userEvent.setup()
    renderNote()

    screen.getByRole('button', { name: 'Despre suma grupului și transferuri' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByTestId('entity-group-note')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByTestId('entity-group-note')).not.toBeInTheDocument()
  })
})
