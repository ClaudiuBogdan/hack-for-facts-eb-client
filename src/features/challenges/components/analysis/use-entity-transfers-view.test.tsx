import { renderHook } from '@testing-library/react'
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
  overview: { totalIncome: 120, totalExpenses: 100, budgetBalance: 20 },
  trends: { income: { currentValue: 120, previousValue: 110 }, expenses: { currentValue: 100, previousValue: 90 }, balance: { currentValue: 20, previousValue: 20 } },
}

beforeEach(() => figures.mockReset().mockReturnValue({ kind: 'loading' }))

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

  it('takes transfers out of the expenses, keeps the balance whole, and compares with last year without them', () => {
    figures.mockImplementation((input?: { reportPeriod: unknown }) => JSON.stringify(input?.reportPeriod ?? null).includes("2024")
      ? { kind: 'ready', totals: { expenses: 95, expenseTransfers: 25, currentTransfers: 25, capitalTransfers: 0, income: 110, incomeTransfers: 0 } }
      : { kind: 'loading' })
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true }))
    const summary = result.current.summary!
    expect(summary.totalExpenses).toBe(70)
    expect(summary.totalIncome).toBe(120)
    expect(summary.pending).toEqual({ expenses: false, income: false })
    expect(summary.notes.expenses).toBe('fără transferuri')
    expect(summary.notes.income).toBe('fără schimbare')
    expect(summary.trends.expenses).toEqual({ currentValue: 70, previousValue: 70 })
    expect(summary.trends.income).toEqual(base.trends.income)
    expect(summary.trends.balance).toEqual(base.trends.balance)
  })

  it('shows no change badge on the expenses until last year without transfers is known, or for a month', () => {
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true }))
    expect(result.current.summary!.trends.expenses).toBeUndefined()
    const { result: month } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, year: null }))
    expect(month.current.summary!.trends.expenses).toBeUndefined()
    expect(figures).toHaveBeenLastCalledWith(expect.objectContaining({ reportType: 'PRINCIPAL_AGGREGATED', enabled: false }))
  })

  it('pulses the expenses while the rows load', () => {
    const { result } = renderHook(() => useEntityTransfersView({ ...base, excluded: true, lineItems: undefined }))
    expect(result.current.summary!.pending.expenses).toBe(true)
    expect(result.current.summary!.notes.expenses).toBeNull()
  })
})
