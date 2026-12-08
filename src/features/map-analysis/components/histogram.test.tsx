import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import type { ClassBand } from '../model/input'
import { axisOver } from '../stats/scale'
import { buildHistogram, sortNumbers, summarize } from '../stats/stats'
import { HistogramChart } from './histogram'
import { histogramColumns } from './histogram-columns'

/** Forty values over three decades, two zeros and one negative: what a logarithmic scale cannot hold. */
const VALUES = sortNumbers([-40, 0, 0, ...Array.from({ length: 40 }, (_, index) => 10 ** (1 + (index / 39) * 3))])

function chart(scale: 'linear' | 'log', band: ClassBand = { kind: 'none' }, onSelect = vi.fn()) {
  const histogram = buildHistogram(VALUES, { scale })
  const first = histogram.bins[0]!
  const last = histogram.bins[histogram.bins.length - 1]!
  const view = render(
    <HistogramChart
      histogram={histogram}
      axis={axisOver(scale, first.x0, last.x1, 6)}
      summary={summarize(VALUES)!}
      unit="RON"
      kind="uat"
      band={band}
      width={640}
      selected={null}
      onSelect={onSelect}
    />,
  )
  return { ...view, histogram, onSelect }
}

describe('histogramColumns', () => {
  it('puts what a logarithmic scale leaves out before the bins: below zero, then zero', () => {
    const columns = histogramColumns(buildHistogram(VALUES, { scale: 'log' }), 'RON')
    expect(columns.slice(0, 2).map((column) => [column.kind, column.count, column.label])).toEqual([
      ['negative', 1, 'below 0'],
      ['zero', 2, 'exactly 0'],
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
    const bars = screen.getAllByRole('option')
    expect(bars).toHaveLength(histogram.bins.length + 2)
    // Counted on the same height scale as the bins, never placed on the logarithmic axis.
    expect(Number(bars[0]!.getAttribute('height'))).toBeGreaterThan(0)
    expect(Number(bars[1]!.getAttribute('height'))).toBeGreaterThan(Number(bars[0]!.getAttribute('height')))
    expect(Number(bars[1]!.getAttribute('x')) + Number(bars[1]!.getAttribute('width'))).toBeLessThan(Number(bars[2]!.getAttribute('x')))
    expect(bars[0]).toHaveAttribute('aria-label', 'below 0: 1 UAT')
    expect(bars[1]).toHaveAttribute('aria-label', 'exactly 0: 2 UATs')
    expect(screen.getByText('< 0')).toBeInTheDocument()
    // „0” twice: the count axis' own zero, and the zero column's name.
    expect(screen.getAllByText('0', { selector: 'text' })).toHaveLength(2)
  })

  it('keeps every bar inside the chart and above the baseline', () => {
    chart('log')
    for (const bar of screen.getAllByRole('option')) {
      const x = Number(bar.getAttribute('x'))
      const width = Number(bar.getAttribute('width'))
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + width).toBeLessThanOrEqual(640)
      expect(width).toBeGreaterThanOrEqual(1)
      expect(Number(bar.getAttribute('height'))).toBeGreaterThanOrEqual(0)
    }
  })

  it('is a list of bars for the keyboard: arrows move, Home and End jump, Enter selects, Escape lets go', () => {
    const { onSelect } = chart('log')
    const list = screen.getByRole('listbox')
    const bars = () => screen.getAllByRole('option')
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(list.getAttribute('aria-activedescendant')).toBe(bars()[0]!.id)
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    fireEvent.keyDown(list, { key: 'ArrowLeft' })
    fireEvent.keyDown(list, { key: 'Enter' })
    expect(onSelect).toHaveBeenLastCalledWith(1)
    fireEvent.keyDown(list, { key: 'End' })
    expect(list.getAttribute('aria-activedescendant')).toBe(bars()[bars().length - 1]!.id)
    fireEvent.keyDown(list, { key: 'Home' })
    expect(list.getAttribute('aria-activedescendant')).toBe(bars()[0]!.id)
    fireEvent.keyDown(list, { key: ' ' })
    expect(onSelect).toHaveBeenLastCalledWith(0)
    fireEvent.keyDown(list, { key: 'Escape' })
    expect(list.getAttribute('aria-activedescendant')).toBeNull()
  })

  it('lets go of the focused bar when the bins change under it: 40 bins, End, then fewer bins (Astra r1 2)', () => {
    // A hundred values in [0, 1) and one at 1,000: Freedman–Diaconis asks for thousands of bins, so it takes 40 (step 25).
    const values = sortNumbers([...Array.from({ length: 100 }, (_, index) => index / 100), 1000])
    const props = (maxBins: number) => {
      const histogram = buildHistogram(values, { scale: 'linear', maxBins })
      const axis = axisOver('linear', histogram.bins[0]!.x0, histogram.bins[histogram.bins.length - 1]!.x1, 6)
      return { histogram, axis, summary: summarize(values)!, unit: 'RON', kind: 'uat' as const, band: { kind: 'none' } as const, width: 640, selected: null, onSelect: vi.fn() }
    }
    const wide = props(40)
    expect(wide.histogram.bins).toHaveLength(40)
    const { rerender } = render(<HistogramChart {...wide} />)
    const list = screen.getByRole('listbox')
    fireEvent.keyDown(list, { key: 'End' })
    expect(list.getAttribute('aria-activedescendant')).toBe(screen.getAllByRole('option')[39]!.id)
    const narrow = props(8)
    expect(narrow.histogram.bins.length).toBeLessThan(40)
    expect(() => rerender(<HistogramChart {...narrow} />)).not.toThrow()
    expect(screen.getAllByRole('option')).toHaveLength(narrow.histogram.bins.length)
    expect(screen.getByRole('listbox').getAttribute('aria-activedescendant')).toBeNull()
  })

  it('draws the map’s colours under the axis as a 4 px band at 60 % opacity', () => {
    const { container } = chart('linear', {
      kind: 'classes',
      classes: [
        { id: 'a', min: -40, max: 2000, color: '#fde68a', label: 'a' },
        { id: 'b', min: 2000, max: null, color: '#b91c1c', label: 'b' },
      ],
    })
    const band = container.querySelector('[data-class-band]')!
    expect(band).toHaveAttribute('opacity', '0.6')
    const rects = band.querySelectorAll('rect')
    expect(rects).toHaveLength(2)
    for (const rect of rects) expect(rect).toHaveAttribute('height', '4')
  })

  it('draws a colour ramp as a gradient whose stops sit at their values', () => {
    const { container } = chart('log', { kind: 'ramp', min: 0, max: 10_000, colors: ['#fde68a', '#b91c1c'] })
    const band = container.querySelector('[data-class-band]')!
    expect(band).toHaveAttribute('opacity', '0.6')
    const stops = [...band.querySelectorAll('stop')].map((stop) => Number(stop.getAttribute('offset')))
    expect(stops.length).toBeGreaterThan(2)
    for (const offset of stops) expect(offset).toBeGreaterThanOrEqual(0)
    // On a logarithmic axis the even value steps bunch up at the right.
    expect(stops[stops.length - 1]! - stops[stops.length - 2]!).toBeLessThan(stops[2]! - stops[1]!)
    const gradient = band.querySelector('linearGradient')!
    expect(band.querySelector('rect')).toHaveAttribute('fill', `url(#${gradient.id})`)
    expect(band.querySelector('rect')).toHaveAttribute('height', '4')
  })
})

