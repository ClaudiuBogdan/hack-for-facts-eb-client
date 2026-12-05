import { render, renderHook, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeSingleTimePeriod } from '@/schemas/reporting'
import type { ExecutionLineItem } from '@/lib/api/entities'

const figures = vi.fn()
vi.mock('../../hooks/use-entity-transfer-figures', () => ({ useEntityTransferFigures: (input: unknown) => figures(input) }))

const { useEntityTransfersView } = await import('./use-entity-transfers-view')

const row = (account_category: 'ch' | 'vn', economic: string, amount: number) => ({
  line_item_id: `${account_category}-${economic}`,
  account_category,
  funding_source_id: 1,
  functionalClassification: { functional_code: account_category === 'vn' ? '04.02.01' : '67.02', functional_name: '' },
  economicClassification: { economic_code: economic, economic_name: '' },
  ytd_amount: amount, quarterly_amount: amount, monthly_amount: amount, amount,
}) as ExecutionLineItem

const lineItems = [row('ch', '51.01.01', 30), row('ch', '10.01.01', 70), row('vn', '', 120)]
const base = {
  entityCui: '4270740',
  enabled: true,
  excluded: false,
  onExcludedChange: vi.fn(),
  lineItems,
  reportType: 'PRINCIPAL_AGGREGATED' as const,
  otherReportType: 'DETAILED' as const,
  onReportTypeToggle: vi.fn(),
  cityHall: true,
  reportPeriod: makeSingleTimePeriod('YEAR', '2025'),
  year: 2025,
  periodLabel: '2025',
  normalization: { normalization: 'total' as const, currency: 'RON' as const },
  money: (value: number) => `${value} RON`,
  settled: true,
  overviewFailed: false,
  overview: { totalIncome: 120, totalExpenses: 100, budgetBalance: 20 },
  trends: { income: { currentValue: 120, previousValue: 110 }, expenses: { currentValue: 100, previousValue: 90 }, balance: { currentValue: 20, previousValue: 20 } },
}

beforeEach(() => figures.mockReset().mockReturnValue({ kind: 'loading' }))

const ready = (totals: Record<string, number>) => ({ kind: 'ready', totals: { expenses: 0, expenseTransfers: 0, currentTransfers: 0, capitalTransfers: 0, income: 0, incomeTransfers: 0, ...totals } })
const isPriorYear = (input?: { reportPeriod: unknown }) => JSON.stringify(input?.reportPeriod ?? null).includes('2024')

describe('useEntityTransfersView', () => {
  it('leaves the cards alone and reads only the other report while transfers are included', () => {
    const { result } = renderHook(() => useEntityTransfersView(base))
    expect(result.current.summary).toBeNull()
    expect(result.current.reportLine).toBeTruthy()
    expect(figures).toHaveBeenCalledWith(expect.objectContaining({ reportType: 'DETAILED', enabled: true }))
    expect(figures).toHaveBeenCalledWith(expect.objectContaining({ reportType: 'PRINCIPAL_AGGREGATED', enabled: false }))
  })

  it('has no report line and no read for it without another report', () => {
    const { result } = renderHook(() => useEntityTransfersView({ ...base, otherReportType: undefined }))
    expect(result.current.reportLine).toBeUndefined()
    expect(figures).not.toHaveBeenCalledWith(expect.objectContaining({ enabled: true }))
  })

  it('takes transfers out of the expenses only, keeps the balance whole, and compares with last year without them', () => {
    figures.mockImplementation((input?: { reportPeriod: unknown }) => isPriorYear(input) ? ready({ expenses: 95, expenseTransfers: 25 }) : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: [...lineItems, { ...row('vn', '', 5), functionalClassification: { functional_code: '37.02.03', functional_name: '' } }] }))
    const summary = result.current.summary!
    expect(summary.totalExpenses).toBe(70)
    expect(summary.totalIncome).toBe(120)
    expect(summary.pending).toEqual({ expenses: false })
    expect(summary.notes.expenses).toBe('fără transferuri')
    expect(summary.notes.income).toBe('fără schimbare')
    expect(summary.trends.expenses).toEqual({ currentValue: 70, previousValue: 70 })
    expect(summary.trends.income).toEqual(base.trends.income)
    expect(summary.trends.balance).toEqual(base.trends.balance)
  })

  it('shows whole figures when this year has no transfers to leave out', () => {
    figures.mockImplementation((input?: { reportPeriod: unknown }) => isPriorYear(input) ? ready({ expenses: 100, expenseTransfers: 40 }) : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: [row('ch', '10.01.01', 100)], overview: { ...base.overview, totalExpenses: 100 } }))
    expect(result.current.summary).toBeNull()
  })

  it('shows no expenses badge while the figure loads, for a month, or with a cached figure for another period', () => {
    figures.mockReturnValue(ready({ expenses: 95, expenseTransfers: 25 }))
    const { result: loading } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: 'loading' }))
    expect(loading.current.summary!.trends.expenses).toBeUndefined()
    const { result: month } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, year: null }))
    expect(month.current.summary!.trends.expenses).toBeUndefined()
  })

  it('pulses the expenses while the rows load', () => {
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: 'loading' }))
    expect(result.current.summary!.pending.expenses).toBe(true)
    expect(result.current.summary!.notes.expenses).toBeNull()
  })

  it('shows whole figures and only the way back when the rows could not be read', () => {
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: 'unavailable' }))
    expect(result.current.summary).toBeNull()
    render(<>{result.current.transfersLine}</>)
    expect(screen.getByRole('button', { name: 'Include transferurile' })).toBeInTheDocument()
    const { result: included } = renderHook(() => useEntityTransfersView({ ...base, lineItems: 'unavailable' }))
    expect(included.current.transfersLine).toBeNull()
  })

  it('previews the other report as the switch will show it: without transfers when they are left out', () => {
    figures.mockImplementation((input?: { reportType: string }) => input?.reportType === 'DETAILED' ? ready({ expenses: 60, expenseTransfers: 15 }) : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true }))
    render(<>{result.current.reportLine}</>)
    expect(screen.getByTestId('explainer-report-line')).toHaveTextContent('Doar primăria a cheltuit 45 RON.')
  })

  it('holds the other report\'s figure while the cards still show another period or setting', () => {
    figures.mockImplementation((input?: { reportType: string }) => input?.reportType === 'DETAILED' ? ready({ expenses: 60 }) : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, settled: false }))
    render(<>{result.current.reportLine}</>)
    expect(screen.getByTestId('explainer-report-line')).not.toHaveTextContent('60 RON')
    expect(screen.getByTestId('explainer-report-line')).toHaveAttribute('aria-busy', 'true')
  })

  it('drops the other report\'s figure, never pulsing, when the cards could not be read for this period', () => {
    figures.mockImplementation((input?: { reportType: string }) => input?.reportType === 'DETAILED' ? ready({ expenses: 60 }) : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, settled: false, overviewFailed: true }))
    render(<>{result.current.reportLine}</>)
    const line = screen.getByTestId('explainer-report-line')
    expect(line).not.toHaveAttribute('aria-busy')
    expect(line).not.toHaveTextContent('a cheltuit')
    expect(screen.getByRole('button', { name: 'Arată doar primăria' })).toBeInTheDocument()
  })
})

