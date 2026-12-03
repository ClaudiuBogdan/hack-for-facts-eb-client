import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useTreemapAmountFilter, type TreemapRangeSelection } from './useTreemapAmountFilter'

describe('useTreemapAmountFilter unit', () => {
  const data = [{ value: 10 }, { value: 20 }]

  it('restores a remounted section’s selection until the value bounds change', () => {
    const rangeSelection = { current: null as TreemapRangeSelection | null }
    const first = renderHook(() => useTreemapAmountFilter({ data, rangeSelection }))
    act(() => first.result.current.amountFilter.onChange([12, 18]))
    first.unmount()

    const renderedRanges: [number, number][] = []
    const next = renderHook(({ rows }) => {
      const filter = useTreemapAmountFilter({ data: rows, rangeSelection })
      renderedRanges.push(filter.amountFilter.range)
      return filter
    }, {
      initialProps: { rows: data },
    })
    expect(renderedRanges[0]).toEqual([12, 18])
    next.rerender({ rows: [{ value: 40 }] })
    expect(next.result.current.amountFilter.range).toEqual([next.result.current.amountFilter.minValue, 40])
  })

  it('names real amounts and the API base year', () => {
    const { result } = renderHook(() =>
      useTreemapAmountFilter({ data, normalization: 'total', currency: 'EUR', inflationAdjusted: true, realBaseYear: 2025 }),
    )
    expect(result.current.unit).toBe('EUR (real 2025)')
  })

  it('says the plain currency for nominal amounts', () => {
    const { result } = renderHook(() =>
      useTreemapAmountFilter({ data, normalization: 'total', currency: 'RON', inflationAdjusted: false, realBaseYear: 2025 }),
    )
    expect(result.current.unit).toBe('RON')
  })
})
