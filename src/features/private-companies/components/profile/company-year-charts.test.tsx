import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { YearBars, type BarSeries } from './company-year-charts'

/**
 * The annual charts keep a gap a gap and a loss under the line, and read a
 * year to the keyboard as they do to a pointer.
 */

const format = (value: number) => String(value)

function bars(series: readonly BarSeries[], extra: Partial<Parameters<typeof YearBars>[0]> = {}) {
  return render(<YearBars years={[2021, 2022, 2023, 2024]} series={series} format={format} label="Rezultat net" emptyLabel={() => 'Niciun bilanț'} {...extra} />)
}

const PROFIT: BarSeries = { key: 'profit', label: 'Profit net', values: [100, null, 50, null], fill: 'fill-primary', swatch: 'bg-primary' }
const LOSS: BarSeries = { key: 'loss', label: 'Pierdere netă', values: [null, null, null, -40], fill: 'fill-destructive/70', swatch: 'bg-destructive/70' }

describe('YearBars', () => {
  it('shades a year with nothing in it rather than drawing a zero, unless an empty year is a real zero', () => {
    const { container, unmount } = bars([PROFIT, LOSS])
    // 2022 alone has neither a profit nor a loss.
    expect(container.querySelectorAll('rect.fill-muted\\/60')).toHaveLength(1)
    expect(container.querySelectorAll('rect.fill-primary')).toHaveLength(2)
    unmount()
    const quiet = bars([PROFIT, LOSS], { shadeEmpty: false })
    expect(quiet.container.querySelectorAll('rect.fill-muted\\/60')).toHaveLength(0)
  })

  it('hangs a loss under the zero line', () => {
    const { container } = bars([PROFIT, LOSS])
    // The emphasised gridline is zero when the axis goes below it.
    const zero = container.querySelector('line.stroke-foreground\\/40')
    const loss = container.querySelector('rect.fill-destructive\\/70') as SVGRectElement
    expect(loss).not.toBeNull()
    // The loss starts at zero and goes down: its top is the zero line.
    expect(Number(loss.getAttribute('y'))).toBeCloseTo(Number(zero?.getAttribute('y1')), 0)
    expect(Number(loss.getAttribute('height'))).toBeGreaterThan(0)
  })

  it('reads the years with the arrow keys, Home and End, and lets go on Escape', () => {
    bars([PROFIT, LOSS])
    const slider = screen.getByRole('slider', { name: 'Rezultat net, 2021–2024' })
    // At rest the newest year speaks.
    expect(slider).toHaveAttribute('aria-valuetext', '2024, Pierdere netă -40')
    fireEvent.focus(slider)
    fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    expect(slider).toHaveAttribute('aria-valuetext', '2023, Profit net 50')
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(slider).toHaveAttribute('aria-valuetext', '2021, Profit net 100')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    // A year with nothing in it says what that means.
    expect(slider).toHaveAttribute('aria-valuetext', '2022, Niciun bilanț')
    fireEvent.keyDown(slider, { key: 'End' })
    expect(slider).toHaveAttribute('aria-valuenow', '3')
    expect(document.querySelector('[data-chart-tooltip]')?.textContent).toContain('2024')
    fireEvent.keyDown(slider, { key: 'Escape' })
    expect(document.querySelector('[data-chart-tooltip]')).toBeNull()
  })

  it('labels whole-number values with whole ticks only', () => {
    const people: BarSeries = { key: 'people', label: 'Salariați', values: [0, 1, 1, 2], fill: 'fill-primary', swatch: 'bg-primary' }
    const { container } = bars([people], { integer: true, legend: false })
    const ticks = [...container.querySelectorAll('span.right-full')].map((tick) => tick.textContent)
    expect(ticks.length).toBeGreaterThan(0)
    expect(ticks.every((tick) => Number.isInteger(Number(tick)))).toBe(true)
  })
})
