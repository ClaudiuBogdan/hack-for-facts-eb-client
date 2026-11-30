/**
 * The chart style switch: outside a `ChartStyleContext` provider every chart draws as it always has (the other pages
 * share this renderer); only inside a `refined` provider do the axes, grid, legend, tooltip and annotations change.
 */
import type { ReactNode } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@/test/test-utils'
import type { Chart, TAnnotation } from '@/schemas/charts'
import { ChartStyleContext, ANNOTATION_Z_INDEX } from '../chart-style'
import { MultiAxisChartContainer } from './MultiAxisChartContainer'
import { CustomSeriesTooltip } from './Tooltips'
import { ChartAnnotation } from './ChartAnnotation'
import type { DataPointPayload } from '../../../hooks/useChartData'

const { seen, record } = vi.hoisted(() => {
  const seen: Record<string, any[]> = {}
  // Each stand-in keeps its props and renders its children, so nested parts are recorded too.
  const record = (name: string) => (props: any) => {
    ;(seen[name] ??= []).push(props)
    return props.children ?? null
  }
  return { seen, record }
})
vi.mock('recharts', () => ({
  XAxis: record('XAxis'),
  YAxis: record('YAxis'),
  CartesianGrid: record('CartesianGrid'),
  Tooltip: record('Tooltip'),
  Legend: record('Legend'),
  ReferenceLine: record('ReferenceLine'),
  ZIndexLayer: record('ZIndexLayer'),
  useChartWidth: () => 800,
  useChartHeight: () => 400,
  usePlotArea: () => ({ x: 50, y: 30, width: 700, height: 340 }),
}))
vi.mock('@visx/annotation', () => ({
  Annotation: record('Annotation'),
  EditableAnnotation: record('EditableAnnotation'),
  Connector: record('Connector'),
  CircleSubject: record('CircleSubject'),
  Label: record('Label'),
}))

const chart = {
  id: 'c1',
  title: 'Test',
  config: { chartType: 'line', color: '#000', showGridLines: true, showLegend: true, showTooltip: true, showAnnotations: true, editAnnotations: true },
  series: [{ id: 's1', type: 'custom-series', label: 'Venituri', enabled: true, config: { color: '#0a0' } }],
  annotations: [],
} as unknown as Chart

const unitMap = new Map([['s1', 'RON']])

const annotation = {
  id: 'a1',
  type: 'annotation',
  enabled: true,
  locked: false,
  title: 'Pandemia',
  subtitle: '2020',
  color: '#2563eb',
  connector: true,
  subject: true,
  label: true,
  pX: 0.5,
  pY: 0.5,
  pXDelta: 0.1,
  pYDelta: 0.1,
} as unknown as TAnnotation

const point = { id: 's1', value: 10, unit: 'RON', initialValue: 10, initialUnit: 'RON', year: 2020, series: chart.series[0] } as unknown as DataPointPayload

const Refined = ({ children }: { readonly children: ReactNode }) => <ChartStyleContext.Provider value="refined">{children}</ChartStyleContext.Provider>

const container = () => <MultiAxisChartContainer chart={chart} unitMap={unitMap} onAnnotationPositionChange={() => {}}>{null}</MultiAxisChartContainer>
const tooltip = () => <CustomSeriesTooltip active payload={[{ payload: { s1: point }, name: 'Venituri', color: '#0a0' }]} label={2020} chartConfig={chart.config} />
const placed = () => <ChartAnnotation annotation={annotation} globalEditable onPositionChange={() => {}} />

beforeEach(() => {
  for (const key of Object.keys(seen)) delete seen[key]
})

describe('without a provider, charts draw as they always have', () => {
  it('keeps the dashed grid, the axis lines and tick marks, the rotated unit and the centred legend', () => {
    render(container())
    expect(seen.CartesianGrid[0].strokeDasharray).toBe('3 3')
    expect(seen.CartesianGrid[0].vertical).toBeUndefined()
    expect(seen.XAxis[0].tickLine).toBeUndefined()
    expect(seen.XAxis[0].tick).toEqual({ fontSize: 12 })
    expect(seen.YAxis[0].axisLine).toBeUndefined()
    expect(seen.YAxis[0].width).toBeUndefined()
    expect(seen.Legend[0].align).toBeUndefined()
    expect(seen.Legend[0].content).toBeUndefined()
    expect(seen.ReferenceLine).toBeUndefined()
  })

  it('keeps the large translucent tooltip', () => {
    const { container: root } = render(tooltip())
    expect(root.firstElementChild).toHaveClass('bg-background/50', 'p-4')
  })

  it('draws an annotation in the chart’s base layer, with its tinted label', () => {
    render(placed())
    expect(seen.ZIndexLayer).toBeUndefined()
    expect(seen.EditableAnnotation[0].labelDragHandleProps).toBeUndefined()
    expect(seen.Label[0].backgroundFill).toBeDefined()
    expect(seen.Label[0].backgroundProps).toBeUndefined()
  })
})

describe('inside a refined provider', () => {
  it('draws horizontal hairlines, bare axes sized to their ticks, a zero line and a left-aligned legend', () => {
    render(<Refined>{container()}</Refined>)
    expect(seen.CartesianGrid[0].vertical).toBe(false)
    expect(seen.CartesianGrid[0].strokeDasharray).toBeUndefined()
    expect(seen.XAxis[0].tickLine).toBe(false)
    expect(seen.YAxis[0].axisLine).toBe(false)
    expect(seen.YAxis[0].tickLine).toBe(false)
    expect(seen.YAxis[0].width).toBe('auto')
    expect(seen.ReferenceLine.map((props) => props.y)).toEqual([0])
    expect(seen.Legend[0].align).toBe('left')
    expect(seen.Legend[0].content).toBeTypeOf('function')
  })

  it('draws the compact tooltip', () => {
    const { container: root } = render(<Refined>{tooltip()}</Refined>)
    expect(root.firstElementChild).not.toHaveClass('bg-background/50')
    expect(root.firstElementChild).toHaveClass('rounded-md', 'border')
    expect(screen.getByText('Venituri')).toBeInTheDocument()
  })

  it('draws an annotation above the lines and dots, with an opaque label', () => {
    render(<Refined>{placed()}</Refined>)
    expect(seen.ZIndexLayer[0].zIndex).toBe(ANNOTATION_Z_INDEX)
    expect(seen.EditableAnnotation[0].labelDragHandleProps).toMatchObject({ r: 4.5, className: expect.stringContaining('no-export') })
    expect(seen.Label[0].backgroundProps).toMatchObject({ className: 'fill-background' })
  })
})

describe('inside a thumbnail provider', () => {
  const Thumbnail = ({ children }: { readonly children: ReactNode }) => <ChartStyleContext.Provider value="thumbnail">{children}</ChartStyleContext.Provider>

  it('draws the plot alone: axes hidden, no grid, legend or tooltip', () => {
    render(<Thumbnail>{container()}</Thumbnail>)
    expect(seen.XAxis[0].hide).toBe(true)
    expect(seen.YAxis.every((props) => props.hide === true)).toBe(true)
    expect(seen.CartesianGrid).toBeUndefined()
    expect(seen.Legend).toBeUndefined()
    expect(seen.Tooltip).toBeUndefined()
  })
})

