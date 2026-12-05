import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createTestQueryClient, render, screen } from '@/test/test-utils'
import type { ReportPeriodInput } from '@/schemas/reporting'
import type { GroupFilterBase } from '../api/group-queries'

const fetchCompleteAggregatedLineItemsMock = vi.fn()

vi.mock('@/lib/api/entity-analytics', () => ({ fetchEntityAnalytics: vi.fn(), fetchCompleteAggregatedLineItems: fetchCompleteAggregatedLineItemsMock }))

const { GroupSumNote } = await import('./group-sum-note')

const PERIOD: ReportPeriodInput = { type: 'YEAR', selection: { interval: { start: '2025', end: '2025' } } }
const BASE: GroupFilterBase = { cuis: ['4204038', '4267117'], reportType: 'PRINCIPAL_AGGREGATED', measure: 'total' }
const row = (ec_c: string, amount: number) => ({ fn_c: '65.02', fn_n: 'Învățământ', ec_c, ec_n: 'Cheltuieli', amount, count: 1 })

function renderNote() {
  return render(<GroupSumNote base={BASE} reportPeriod={PERIOD} memberCount={7} />, { queryClient: createTestQueryClient() })
}

describe('GroupSumNote', () => {
  beforeEach(() => {
    fetchCompleteAggregatedLineItemsMock.mockReset()
    fetchCompleteAggregatedLineItemsMock.mockResolvedValue({ nodes: [row('51.01.01', 1_000_000_000), row('51.02.12', 480_000_000), row('10.01.01', 100)] })
  })

  it('opens on a click and names the amount on the transfer codes', async () => {
    renderNote()

    await userEvent.click(screen.getByRole('button', { name: 'Despre suma grupului și transferuri' }))

    const note = await screen.findByTestId('entity-group-note')
    expect(note).toHaveTextContent('Sumele adună rapoartele celor 7 instituții, așa cum apar pe paginile lor.')
    expect(await screen.findByText(/Transferurile către instituții publice sunt incluse: .+ din cheltuieli \(codurile 51\.01 și 51\.02\)\./u)).toBeInTheDocument()
    expect(note).toHaveTextContent('Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați.')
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

  it('leaves the amount sentence out while the expense rows are unread', async () => {
    fetchCompleteAggregatedLineItemsMock.mockReturnValue(new Promise(() => undefined))
    renderNote()

    await userEvent.click(screen.getByRole('button', { name: 'Despre suma grupului și transferuri' }))

    const note = await screen.findByTestId('entity-group-note')
    expect(note).toHaveTextContent('Sumele adună rapoartele celor 7 instituții')
    expect(note).not.toHaveTextContent('Transferurile către instituții publice')
    expect(note).toHaveTextContent('Datele nu arată cine a primit un transfer')
  })
})
