import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@/test/test-utils'
import type { CompanyProfileModel } from '../../lib/company-profile-model'
import { CompanyMoneyTable } from './company-money-table'

/**
 * The public-money chart's data as a table in the server's HTML (contract C6, CSEO-012): a reader or an agent with
 * no JavaScript reads the same years and sums the bars draw, collapsed under the chart as on the entity page.
 */

const money = {
  byYear: [
    { year: 2024, contracts: 1_500_000, direct: 0, other: 25_000, count: 4, unvalued: 0 },
    { year: 2025, contracts: 0, direct: 82_000, other: 0, count: 2, unvalued: 0 },
    { year: 2026, contracts: 300_000, direct: 0, other: 0, count: 1, unvalued: 0 },
  ],
  openYears: [2026],
} as unknown as CompanyProfileModel['money']

describe('CompanyMoneyTable', () => {
  it('is collapsed under the chart, and says its unit', () => {
    const { container } = render(<CompanyMoneyTable money={money} />)
    const details = container.querySelector('details')
    expect(details).not.toBeNull()
    expect(details?.open).toBe(false)
    expect(screen.getByText('Vezi datele graficului')).toBeInTheDocument()
    expect(screen.getByRole('table').querySelector('caption')?.textContent).toMatch(/lei/u)
  })

  it('has one row per year, the bars’ series as columns, and an incomplete year marked partial', () => {
    render(<CompanyMoneyTable money={money} />)
    const table = within(screen.getByRole('table'))
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toHaveLength(4)
    const rowHeaders = table.getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(rowHeaders).toEqual(['2024', '2025', '2026 (parțial)'])
  })

  it('has no direct-purchase column when no year has a direct purchase: a column of dashes would say "none" (D6, CSEO-034)', () => {
    const none = { ...money, byYear: money.byYear.map((year) => ({ ...year, direct: 0 })) } as unknown as CompanyProfileModel['money']
    render(<CompanyMoneyTable money={none} />)
    const table = within(screen.getByRole('table'))
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toHaveLength(3)
    expect(table.queryByRole('columnheader', { name: 'Achiziții directe' })).toBeNull()
  })

  it('marks the years before the direct purchases are counted as left out, not as a dash', () => {
    const since = { ...money, directPurchases: { fromYear: 2025, through: '2026-12-16', shown: true } } as unknown as CompanyProfileModel['money']
    render(<CompanyMoneyTable money={since} />)
    const cells = (year: string) => within(screen.getByRole('rowheader', { name: year }).closest('tr') as HTMLElement).getAllByRole('cell').map((cell) => cell.textContent)
    expect(cells('2024')[1]).toBe('neincluse')
    expect(cells('2026 (parțial)')[1]).toBe('—')
  })

  it('shows a year with no payment of a kind as a dash, not a zero', () => {
    render(<CompanyMoneyTable money={money} />)
    const row2025 = within(screen.getByRole('rowheader', { name: '2025' }).closest('tr') as HTMLElement)
    expect(row2025.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['—', expect.stringMatching(/82/u), '—'])
  })
})
