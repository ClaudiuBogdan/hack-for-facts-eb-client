import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { YearRangeSlider } from './YearRangeSlider'

describe('the chart’s year range control', () => {
  it('says every year is shown when the chart has no range, and offers no reset', () => {
    render(<YearRangeSlider value={[1992, 2026]} min={1992} max={2026} onChange={vi.fn()} allYears onAllYears={vi.fn()} />)
    expect(screen.getByText(/1992–2026/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Afișează toți anii|Show all years/ })).not.toBeInTheDocument()
  })

  it('clears a saved range back to every year', () => {
    const onAllYears = vi.fn()
    render(<YearRangeSlider value={[2016, 2020]} min={1992} max={2026} onChange={vi.fn()} onAllYears={onAllYears} />)
    fireEvent.click(screen.getByRole('button', { name: /Afișează toți anii|Show all years/ }))
    expect(onAllYears).toHaveBeenCalledOnce()
  })

  afterEach(() => vi.useRealTimers())

  it('drops a move still waiting to be saved when the range is cleared', () => {
    vi.useFakeTimers()
    const onChange = vi.fn()
    const onAllYears = vi.fn()
    render(<YearRangeSlider value={[2016, 2020]} min={1992} max={2026} onChange={onChange} onAllYears={onAllYears} />)
    fireEvent.keyDown(screen.getAllByRole('slider')[0], { key: 'ArrowRight' })
    fireEvent.click(screen.getByRole('button', { name: /Afișează toți anii|Show all years/ }))
    vi.advanceTimersByTime(1000)
    expect(onAllYears).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('shows the one year a chart holds without a slider: a slider needs two', () => {
    render(<YearRangeSlider value={[2008, 2008]} min={2008} max={2008} onChange={vi.fn()} allYears />)
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
    expect(screen.getByText(/2008/)).toBeInTheDocument()
  })
})
