/**
 * On a phone the value axis is mirrored into the plot to save room. Recharts draws no ticks at all for an axis
 * given no width, so a reader saw lines without a scale: the axis must keep a width its tick labels fit in.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from '@/test/test-utils'
import type { Chart } from '@/schemas/charts'
import { MultiAxisChartContainer } from './MultiAxisChartContainer'

const { yAxes } = vi.hoisted(() => ({ yAxes: [] as Record<string, unknown>[] }))

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => true }))
vi.mock('recharts', () => ({
  XAxis: () => null,
  YAxis: (props: Record<string, unknown>) => {
    yAxes.push(props)
    return null
  },
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
}))
vi.mock('./ChartAnnotation', () => ({ ChartAnnotation: () => null }))

const chart = {
  id: 'chart-1',
  title: 'Test',
  config: { chartType: 'line', color: '#000', showLegend: true, showTooltip: true, showGridLines: true, editAnnotations: false, showAnnotations: false },
  series: [
    { id: 's1', type: 'custom-series', label: 'Venituri', enabled: true, config: { color: '#0a0' } },
    { id: 's2', type: 'custom-series', label: 'Populație', enabled: true, config: { color: '#00a' } },
  ],
  annotations: [],
} as unknown as Chart

beforeEach(() => {
  yAxes.length = 0
})

describe('MultiAxisChartContainer on a phone', () => {
  it('keeps every mirrored value axis wide enough to draw its tick labels, such as „4,5 mii”', () => {
    const unitMap = new Map([
      ['s1', 'RON'],
      ['s2', 'persons'],
    ])
    render(
      <MultiAxisChartContainer chart={chart} unitMap={unitMap} onAnnotationPositionChange={() => {}}>
        {null}
      </MultiAxisChartContainer>,
    )
    expect(yAxes).toHaveLength(2)
    for (const axis of yAxes) {
      expect(axis.mirror).toBe(true)
      expect(axis.width).toBeGreaterThanOrEqual(64)
    }
  })
})
