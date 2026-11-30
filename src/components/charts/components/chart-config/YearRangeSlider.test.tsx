import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { YearRangeSlider } from './YearRangeSlider'

describe('the chart’s year range control', () => {
  it('says every year is shown when the chart has no range, and offers no reset', () => {
    render(<YearRangeSlider value={[1992, 2026]} min={1992} max={2026} onChange={vi.fn()} allYears onAllYears={vi.fn()} />)
    expect(screen.getByText(/1992–2026/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Toți anii|All years/ })).not.toBeInTheDocument()
  })

  it('clears a saved range back to every year', () => {
    const onAllYears = vi.fn()
    render(<YearRangeSlider value={[2016, 2020]} min={1992} max={2026} onChange={vi.fn()} onAllYears={onAllYears} />)
    fireEvent.click(screen.getByRole('button', { name: /Toți anii|All years/ }))
    expect(onAllYears).toHaveBeenCalledOnce()
  })
})
