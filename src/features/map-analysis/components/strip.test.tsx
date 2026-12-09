import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@/test/test-utils'
import { buildReportVector } from '../model/report-model'
import { axisFor, axisPosition, hashUnit } from '../stats/scale'
import { findUnusual, summarize } from '../stats/stats'
import { StripChart } from './strip'

function vectorOf(values: readonly number[]) {
  return buildReportVector(new Map(values.map((value, index) => [`p${index + 1}`, String(value)])))
}

type MockFn = { mock: { calls: unknown[] } }
const calls = (fn: unknown) => (fn as MockFn).mock.calls.length

function drawingContext() {
  return document.createElement('canvas').getContext('2d')!
}

describe('StripChart', () => {
  it('draws every place on a logarithmic axis: those of 0 or less in their own lane at its left', () => {
    const vector = vectorOf([0, 0, 10, 20, 50, 100, 200, 500, 1000, 1000])
    const context = drawingContext()
    const before = calls(context.arc)
    render(
      <StripChart
        vector={vector}
        axis={axisFor('log', 10, 1000, 6)}
        summary={summarize(vector.values)!}
        unusual={findUnusual(vector.values, 'linear', 3)}
        unit="RON"
        nameOf={(key) => ({ name: key, context: '' })}
        width={640}
      />,
    )
    expect(calls(context.arc) - before).toBe(10)
    expect(screen.getByText('≤ 0')).toBeInTheDocument()
  })

  it('does no drawing on the canvas when the pointer moves: only the ring and the tooltip', async () => {
    const values = [10, 20, 30, 40, 50, 60, 70, 80]
    const vector = vectorOf(values)
    const axis = axisFor('linear', 0, 100, 6)
    const { container } = render(
      <StripChart
        vector={vector}
        axis={axis}
        summary={summarize(vector.values)!}
        unusual={findUnusual(vector.values, 'linear', 3)}
        unit="RON"
        nameOf={(key) => ({ name: `Locul ${key}`, context: '' })}
        width={640}
      />,
    )
    const context = drawingContext()
    const drawn = calls(context.clearRect)
    const layer = container.querySelector('.touch-pan-y')!
    // The fourth place: x along the 580 px plot, y its fixed jitter in the 76 px lane.
    const index = 3
    fireEvent.pointerMove(layer, { clientX: axisPosition(axis, values[index]!) * 580, clientY: 5 + hashUnit(vector.keys[index]!) * 66, pointerType: 'mouse' })
    await waitFor(() => expect(screen.getByText('Locul p4')).toBeInTheDocument())
    expect(calls(context.clearRect)).toBe(drawn)
  })
})
