/**
 * On a phone the value axis is mirrored into the plot to save room. Recharts draws no ticks at all for an axis
 * given no width, so a reader saw lines without a scale: the axis must keep a width its tick labels fit in.
 * 80 px is what a browser needs for „4,5 mii” on one line (48 px wraps it); jsdom cannot measure text.
 * Mirrored axes on the same side stack by their width, so only the first left and first right axis get one.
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
    { id: 's3', type: 'custom-series', label: 'Cota', enabled: true, config: { color: '#a00' } },
  ],
  annotations: [],
} as unknown as Chart

beforeEach(() => {
  yAxes.length = 0
})

describe('MultiAxisChartContainer on a phone', () => {
  it('keeps the first left and right value axes wide enough to draw their tick labels, such as „4,5 mii”', () => {
    const unitMap = new Map([
      ['s1', 'RON'],
      ['s2', 'persons'],
      ['s3', 'RON'],
    ])
    render(
      <MultiAxisChartContainer chart={chart} unitMap={unitMap} onAnnotationPositionChange={() => {}}>
        {null}
      </MultiAxisChartContainer>,
    )
    expect(yAxes).toHaveLength(2)
    for (const axis of yAxes) {
      expect(axis.mirror).toBe(true)
      expect(axis.width).toBeGreaterThanOrEqual(80)
    }
  })

  it('gives a third axis no width, so it never stacks off the plot', () => {
    const unitMap = new Map([
      ['s1', 'RON'],
      ['s2', 'persons'],
      ['s3', '%'],
    ])
    render(
      <MultiAxisChartContainer chart={chart} unitMap={unitMap} onAnnotationPositionChange={() => {}}>
        {null}
      </MultiAxisChartContainer>,
    )
    expect(yAxes.map((axis) => [axis.yAxisId, axis.orientation, axis.width])).toEqual([
      ['yaxis-0', 'left', 80],
      ['yaxis-1', 'right', 80],
      ['yaxis-2', 'left', 0],
    ])
  })
})
