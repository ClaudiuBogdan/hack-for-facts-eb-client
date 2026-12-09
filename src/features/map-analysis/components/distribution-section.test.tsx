import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { axisOver } from '../stats/scale'
import { buildHistogram, summarize, type Histogram } from '../stats/stats'
import { reportInput } from './__fixtures__/report-input'
import { DistributionSection } from './distribution-section'
import type { SeriesFacts } from './report-layout'

const input = reportInput()
const vector = input.vectors.get('expenses')!
const facts: SeriesFacts = {
  series: input.series[1]!,
  vector,
  summary: summarize(vector.values)!,
  kind: 'uat',
  scale: 'linear',
  nameOf: (key) => ({ name: key, context: '' }),
  onShow: () => {},
}

function section(histogram: Histogram) {
  const first = histogram.bins[0]!
  const last = histogram.bins[histogram.bins.length - 1]!
  return <DistributionSection facts={facts} histogram={histogram} axis={axisOver('linear', first.x0, last.x1, 6)} band={{ kind: 'none' }} width={640} canLog onScaleChange={() => {}} />
}

describe('DistributionSection', () => {
  it('lets go of a chosen bar when the bins change (a resize, a scale from the link)', () => {
    const { rerender } = render(section(buildHistogram(vector.values, { scale: 'linear', maxBins: 40 })))
    const bars = screen.getByRole('listbox')
    fireEvent.keyDown(bars, { key: 'Home' })
    fireEvent.keyDown(bars, { key: 'Enter' })
    expect(screen.getByRole('button', { name: "Close the range's list" })).toBeInTheDocument()
    rerender(section(buildHistogram(vector.values, { scale: 'linear', maxBins: 8 })))
    expect(screen.queryByRole('button', { name: "Close the range's list" })).toBeNull()
  })
})
