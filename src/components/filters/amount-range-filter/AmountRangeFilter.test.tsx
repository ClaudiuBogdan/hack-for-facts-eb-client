import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@/test/test-utils'
import { AmountRangeFilter } from './AmountRangeFilter'

describe('AmountRangeFilter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['', undefined],
    ['0', '0'],
    ['2500', '2500'],
    ['-5', '0'],
  ])('a maximum typed as "%s" is sent as %s: an emptied field is no limit, not a limit of 0', (typed, sent) => {
    const onMinValueChange = vi.fn()
    const onMaxValueChange = vi.fn()
    render(<AmountRangeFilter minValue={10} maxValue={100} onMinValueChange={onMinValueChange} onMaxValueChange={onMaxValueChange} />)

    fireEvent.change(screen.getByLabelText('Valoare Maxima'), { target: { value: typed } })
    vi.advanceTimersByTime(1_000)

    expect(onMaxValueChange.mock.calls).toEqual([[sent]])
    expect(onMinValueChange).not.toHaveBeenCalled()
  })

  it('keeps the maximum being typed when the minimum before it is applied', () => {
    const props = { onMinValueChange: vi.fn(), onMaxValueChange: vi.fn() }
    const { rerender } = render(<AmountRangeFilter {...props} />)

    fireEvent.change(screen.getByLabelText('Valoare Maxima'), { target: { value: '5000' } })
    rerender(<AmountRangeFilter {...props} minValue="1000" />)

    expect(screen.getByLabelText('Valoare Minima')).toHaveValue(1000)
    expect(screen.getByLabelText('Valoare Maxima')).toHaveValue(5000)
  })

  it('applies what was typed when the field is left, and the panel closed, before the wait is over', () => {
    const onMaxValueChange = vi.fn()
    const { unmount } = render(<AmountRangeFilter onMinValueChange={vi.fn()} onMaxValueChange={onMaxValueChange} />)

    fireEvent.change(screen.getByLabelText('Valoare Maxima'), { target: { value: '5000' } })
    fireEvent.blur(screen.getByLabelText('Valoare Maxima'))
    unmount()
    vi.advanceTimersByTime(1_000)

    expect(onMaxValueChange.mock.calls).toEqual([['5000']])
  })

  it('says an emptied minimum at once, so it holds when the panel closes right after', () => {
    const onMinValueChange = vi.fn()
    const { unmount } = render(<AmountRangeFilter minValue={10} onMinValueChange={onMinValueChange} onMaxValueChange={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Valoare Minima'), { target: { value: '25' } })
    fireEvent.change(screen.getByLabelText('Valoare Minima'), { target: { value: '' } })
    unmount()
    vi.advanceTimersByTime(1_000)

    expect(onMinValueChange.mock.calls).toEqual([[undefined]])
  })
})
