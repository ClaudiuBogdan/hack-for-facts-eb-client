import { fireEvent, render, screen } from '@/test/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { FUNKY_STATEMENTS } from '../test/fixtures'
import { yearSeries } from '../model'
import { yearReading } from '../year-reading'
import { NgoYearsChart } from './ngo-years-chart'

vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))

describe('NgoYearsChart', () => {
  const series = yearSeries(FUNKY_STATEMENTS)

  it('reads nothing at rest, and a year’s revenue, expenses and result in a tooltip on the pointer or the keys', () => {
    const { container } = render(<NgoYearsChart series={series} />)
    expect(container.querySelector('[data-chart-tooltip]')).toBeNull()
    const chart = screen.getByRole('slider')
    fireEvent.focus(chart)
    const tooltip = container.querySelector('[data-chart-tooltip]')!
    const last = series[series.length - 1]!
    expect(tooltip).toHaveTextContent(String(last.year))
    expect(tooltip).toHaveTextContent('Venituri totale')
    expect(tooltip).toHaveTextContent('Cheltuieli totale')
    fireEvent.keyDown(chart, { key: 'Home' })
    expect(chart).toHaveAttribute('aria-valuetext', yearReading(series[0]!))
    fireEvent.keyDown(chart, { key: 'Escape' })
    expect(container.querySelector('[data-chart-tooltip]')).toBeNull()
  })

  it('says a year with no statement as such, never a zero', () => {
    const gap = series.find((point) => !point.statement)!
    expect(yearReading(gap)).toBe(`${gap.year}: nicio situație pe platformă`)
    const { container } = render(<NgoYearsChart series={series} />)
    const chart = screen.getByRole('slider')
    fireEvent.focus(chart)
    const index = series.indexOf(gap)
    for (let step = series.length - 1; step > index; step -= 1) fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(container.querySelector('[data-chart-tooltip]')).toHaveTextContent('Nicio situație pe platformă pentru acest an')
  })

  it('marks a filed year with no revenue figure apart from a zero revenue', () => {
    const [latest, previous, ...rest] = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const revenue = (value: string | null) => (statement: typeof latest) => ({
      ...statement!,
      indicators: statement!.indicators.map((indicator) => (indicator.code === 'I38' ? { ...indicator, value } : indicator)),
    })
    const { container } = render(<NgoYearsChart series={yearSeries([revenue(null)(latest), revenue('0')(previous), ...rest])} />)
    // The blank cell: one dashed mark, and its legend; the zero: no bar and no mark.
    expect(container.querySelectorAll('rect[data-bar="missing"]')).toHaveLength(1)
    expect(container).toHaveTextContent('Fără cifră pe platformă')
  })

  it('draws a deficit below the zero line, in red, and calls it a deficit', () => {
    const [latest, ...rest] = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const deficit = {
      ...latest!,
      indicators: latest!.indicators.map((indicator) =>
        /Excedent/iu.test(indicator.label) ? { ...indicator, value: '0' } : /^Deficit\b/iu.test(indicator.label) && !/activit/iu.test(indicator.label) ? { ...indicator, value: '50000' } : indicator,
      ),
    }
    const { container } = render(<NgoYearsChart series={yearSeries([deficit, ...rest])} />)
    expect(container.querySelector('rect[data-bar="result"].fill-destructive\\/70')).not.toBeNull()
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toMatch(/deficit 50\.000 lei$/)
  })
})
