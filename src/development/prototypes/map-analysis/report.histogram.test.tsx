import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { HistogramChart, histogramColumns } from './report.histogram'
import { axisOver } from './report.scale'
import { buildHistogram, sortNumbers, summarize } from './report.stats'

/** Forty values over three decades, two zeros and one negative: what a logarithmic scale cannot hold. */
const VALUES = sortNumbers([-40, 0, 0, ...Array.from({ length: 40 }, (_, index) => 10 ** (1 + (index / 39) * 3))])

function chart(scale: 'linear' | 'log', onSelect = vi.fn()) {
  const histogram = buildHistogram(VALUES, { scale })
  const first = histogram.bins[0]!
  const last = histogram.bins[histogram.bins.length - 1]!
  render(
    <HistogramChart
      histogram={histogram}
      axis={axisOver(scale, first.x0, last.x1, 6)}
      summary={summarize(VALUES)!}
      unit="RON"
      kind="uat"
      band={{ kind: 'none' }}
      width={640}
      selected={null}
      onSelect={onSelect}
    />,
  )
  return { histogram, onSelect }
}

describe('histogramColumns', () => {
  it('puts what a logarithmic scale leaves out before the bins: below zero, then zero', () => {
    const columns = histogramColumns(buildHistogram(VALUES, { scale: 'log' }), 'RON')
    expect(columns.slice(0, 2).map((column) => [column.kind, column.count])).toEqual([
      ['negative', 1],
      ['zero', 2],
    ])
    expect(columns.slice(2).every((column) => column.kind === 'bin')).toBe(true)
    expect(columns.reduce((sum, column) => sum + column.count, 0)).toBe(VALUES.length)
  })

  it('has only bins on a linear scale', () => {
    const columns = histogramColumns(buildHistogram(VALUES, { scale: 'linear' }), 'RON')
    expect(columns.every((column) => column.kind === 'bin')).toBe(true)
    expect(columns.reduce((sum, column) => sum + column.count, 0)).toBe(VALUES.length)
  })
})

describe('HistogramChart', () => {
  it('draws one bar per column, the zero and below-zero columns with their own names under them', () => {
    const { histogram } = chart('log')
    const bars = screen.getAllByRole('option', { hidden: true })
    expect(bars).toHaveLength(histogram.bins.length + 2)
    // Counted on the same height scale as the bins, never placed on the logarithmic axis.
    expect(Number(bars[0]!.getAttribute('height'))).toBeGreaterThan(0)
    expect(Number(bars[1]!.getAttribute('height'))).toBeGreaterThan(Number(bars[0]!.getAttribute('height')))
    expect(Number(bars[1]!.getAttribute('x')) + Number(bars[1]!.getAttribute('width'))).toBeLessThan(Number(bars[2]!.getAttribute('x')))
    expect(screen.getByText('< 0')).toBeInTheDocument()
    // „0” twice: the count axis' own zero, and the zero column's name.
    expect(screen.getAllByText('0', { selector: 'text' })).toHaveLength(2)
  })

  it('keeps every bar inside the chart and above the baseline', () => {
    chart('log')
    for (const bar of screen.getAllByRole('option', { hidden: true })) {
      const x = Number(bar.getAttribute('x'))
      const width = Number(bar.getAttribute('width'))
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(640)
      expect(width).toBeGreaterThanOrEqual(1)
      expect(Number(bar.getAttribute('height'))).toBeGreaterThanOrEqual(0)
    }
  })

  it('is a list of bars for the keyboard: arrows move, Enter selects, Escape lets go', () => {
    const { onSelect } = chart('log')
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(list.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option', { hidden: true })[0]!.id)
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    fireEvent.keyDown(list, { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith(2)
    fireEvent.keyDown(list, { key: 'End' })
    const bars = screen.getAllByRole('option', { hidden: true })
    expect(list.getAttribute('aria-activedescendant')).toBe(bars[bars.length - 1]!.id)
    fireEvent.keyDown(list, { key: 'Escape' })
    expect(list.getAttribute('aria-activedescendant')).toBeNull()
  })
})
