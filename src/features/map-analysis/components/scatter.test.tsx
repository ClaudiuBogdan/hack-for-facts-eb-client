import { describe, expect, it } from 'vitest'
import { fireEvent, render } from '@/test/test-utils'
import { axisOver } from '../stats/scale'
import { ScatterChart } from './scatter'

/** Three places on round axes: in a 640 px chart (420 high) the plot is 568 × 350 px from (56, 26). */
const PAIRS = { keys: ['1001', '1002', '1003'], x: Float64Array.from([10, 50, 90]), y: Float64Array.from([10, 50, 90]) }
const PLOT = { width: 640 - 56 - 16, height: 420 - 26 - 44 }
const AXIS = axisOver('linear', 0, 100, 4)

/** A tap on the plot's overlay at a dot's place (the overlay's own box starts at 0, 0 in the test DOM). */
function tap(overlay: Element, x: number, y: number) {
  fireEvent.pointerDown(overlay, { pointerType: 'touch', clientX: (x / 100) * PLOT.width, clientY: (1 - y / 100) * PLOT.height })
}

describe('ScatterChart', () => {
  it('moves its ring and its tooltip from dot to dot without adding or removing an element (Task 7, 14)', () => {
    const { container } = render(
      <ScatterChart
        pairs={PAIRS}
        xAxis={AXIS}
        yAxis={AXIS}
        trend={undefined}
        far={[]}
        xLabel="Populație"
        yLabel="Cheltuieli"
        xUnit="loc."
        yUnit="RON"
        nameOf={(key) => ({ name: `Localitatea ${key}`, context: 'Cluj' })}
        width={640}
        labelCount={6}
      />,
    )
    const chart = container.querySelector('[data-chart="scatter"]')!
    const overlay = chart.querySelector('.touch-pan-y')!
    // Inserting or removing an element under the page's `:has()` rules recalculates the style of the whole page.
    const changes = new MutationObserver(() => {})
    changes.observe(chart, { childList: true, subtree: true })
    tap(overlay, 10, 10)
    expect(chart).toHaveTextContent('Localitatea 1001, Cluj')
    tap(overlay, 90, 90)
    expect(chart).toHaveTextContent('Localitatea 1003, Cluj')
    expect(chart).not.toHaveTextContent('Localitatea 1001')
    // Away from every dot: the tooltip and the ring are hidden, kept for the next point.
    tap(overlay, 30, 80)
    expect(chart.querySelector('.bg-popover')).toHaveClass('invisible')
    expect(chart.querySelector('circle.stroke-foreground')).toHaveClass('invisible')
    tap(overlay, 50, 50)
    expect(chart.querySelector('.bg-popover')).not.toHaveClass('invisible')
    expect(chart).toHaveTextContent('Localitatea 1002, Cluj')
    const structural = changes.takeRecords().filter((record) => [...record.addedNodes, ...record.removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE))
    changes.disconnect()
    expect(structural).toEqual([])
  })
})
