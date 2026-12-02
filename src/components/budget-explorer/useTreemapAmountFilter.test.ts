import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useTreemapAmountFilter } from './useTreemapAmountFilter'

describe('useTreemapAmountFilter unit', () => {
  const data = [{ value: 10 }, { value: 20 }]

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
