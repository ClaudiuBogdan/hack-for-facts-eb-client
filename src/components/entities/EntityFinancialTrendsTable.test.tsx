import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EntityFinancialTrendsTable } from './EntityFinancialTrendsTable'

const series = (points: Array<[string, number]>, unit = 'RON') => ({
  seriesId: 's',
  xAxis: { name: 'Period', type: 'STRING' as const, unit: 'YEAR' },
  yAxis: { name: 'Amount', type: 'FLOAT' as const, unit },
  data: points.map(([x, y]) => ({ x, y })),
})

const NOW = new Date('2026-11-28T12:00:00Z')

describe('EntityFinancialTrendsTable', () => {
  it('writes the chart series as a table, one row per period, the current year marked partial', () => {
    render(
      <EntityFinancialTrendsTable
        incomeTrend={series([['2025', 100], ['2026', 70], ['2024', 80]])}
        expenseTrend={series([['2024', 85], ['2025', 90], ['2026', 60]])}
        balanceTrend={series([['2024', -5], ['2025', 10], ['2026', 10]])}
        normalizationOptions={{ normalization: 'total', currency: 'RON' }}
        now={NOW}
      />,
    )

    const table = screen.getByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(within(rows[1]!).getByRole('rowheader')).toHaveTextContent('2024')
    expect(within(rows[3]!).getByRole('rowheader')).toHaveTextContent('2026 (parțial)')
    expect(within(rows[2]!).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['100', '90', '10'])
    expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Perioadă', 'Venituri', 'Cheltuieli', 'Venituri − cheltuieli'])
    expect(table).toHaveTextContent('Valori în RON.')
  })

  it('marks a year partial until the data has all its months, also in January', () => {
    render(
      <EntityFinancialTrendsTable
        incomeTrend={series([['2025', 100], ['2026', 120]])}
        normalizationOptions={{ normalization: 'total', currency: 'RON' }}
        now={new Date('2027-01-15T12:00:00Z')}
        latestCompleteYear={2025}
      />,
    )

    const headers = within(screen.getByRole('table')).getAllByRole('rowheader').map((cell) => cell.textContent)
    expect(headers).toEqual(['2025', '2026 (parțial)'])
  })

  it('sits collapsed in a details element, so it does not crowd the page', () => {
    const { container } = render(
      <EntityFinancialTrendsTable incomeTrend={series([['2025', 1]])} normalizationOptions={{ normalization: 'total', currency: 'RON' }} now={NOW} />,
    )

    expect(container.querySelector('details')).not.toHaveAttribute('open')
    expect(container.querySelector('summary')).toHaveTextContent('Vezi datele graficului')
  })

  it('lets a keyboard reach columns a narrow screen scrolls: the table scrolls in a focusable region named by the summary', () => {
    render(<EntityFinancialTrendsTable incomeTrend={series([['2025', 1]])} normalizationOptions={{ normalization: 'total', currency: 'RON' }} now={NOW} />)

    const region = screen.getByRole('region', { name: 'Vezi datele graficului' })
    expect(region).toHaveAttribute('tabindex', '0')
    expect(region).toContainElement(screen.getByRole('table'))
  })

  it('names the unit the chart uses (per capita, growth)', () => {
    const { rerender } = render(
      <EntityFinancialTrendsTable incomeTrend={series([['2025', 1]])} normalizationOptions={{ normalization: 'per_capita', currency: 'EUR' }} now={NOW} />,
    )
    expect(screen.getByRole('table')).toHaveTextContent(/Valori în EUR/u)

    rerender(<EntityFinancialTrendsTable incomeTrend={series([['2025', 1]], '%')} normalizationOptions={{ normalization: 'total', currency: 'RON', show_period_growth: true }} now={NOW} />)
    expect(screen.getByRole('table')).toHaveTextContent('Valori în %.')
  })

  it('names real values with the API base year, and nominal ones plainly', () => {
    const { rerender } = render(
      <EntityFinancialTrendsTable incomeTrend={series([['2025', 1]])} normalizationOptions={{ normalization: 'total', currency: 'RON', inflation_adjusted: true }} realBaseYear={2025} now={NOW} />,
    )
    expect(screen.getByRole('table')).toHaveTextContent('Valori în RON (real 2025).')

    rerender(<EntityFinancialTrendsTable incomeTrend={series([['2025', 1]])} normalizationOptions={{ normalization: 'total', currency: 'RON', inflation_adjusted: false }} realBaseYear={2025} now={NOW} />)
    expect(screen.getByRole('table')).toHaveTextContent('Valori în RON.')
  })

  it('keeps a period the chart marks missing as a row with no values, never a jump', () => {
    render(
      <EntityFinancialTrendsTable
        incomeTrend={{ ...series([['2020', 1], ['2022', 3]]), missingPeriods: ['2021'] }}
        normalizationOptions={{ normalization: 'total', currency: 'RON' }}
        now={NOW}
      />,
    )

    const rows = within(screen.getByRole('table')).getAllByRole('row')
    expect(rows.map((row) => within(row).queryByRole('rowheader')?.textContent).filter(Boolean)).toEqual(['2020', '2021', '2022'])
    expect(within(rows[2]!).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['—', '—', '—'])
  })

  it('renders nothing without data', () => {
    const { container } = render(<EntityFinancialTrendsTable normalizationOptions={{ normalization: 'total', currency: 'RON' }} now={NOW} />)

    expect(container).toBeEmptyDOMElement()
  })
})
