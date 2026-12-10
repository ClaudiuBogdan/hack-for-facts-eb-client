import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useSeriesBackTarget } from './use-series-back-target'

const maps = vi.hoisted(() => ({
  query: vi.fn((_mapId: string, _enabled: boolean): { data?: { id: string; title: string } } => ({ data: undefined })),
}))
vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  useAdvancedMapAnalyticsMapQuery: maps.query,
}))

describe('useSeriesBackTarget', () => {
  it('goes back to the list when the page was not opened from a map, without asking for one', () => {
    const { result } = renderHook(() => useSeriesBackTarget(undefined))
    expect(result.current).toEqual({ to: '/maps/datasets', label: 'Back to Data series', short: 'Data series' })
    expect(maps.query).toHaveBeenLastCalledWith('', false)
  })

  it('goes back to the map the author can read', () => {
    maps.query.mockReturnValueOnce({ data: { id: 'm1', title: 'Șomaj' } })
    const { result } = renderHook(() => useSeriesBackTarget('m1'))
    expect(maps.query).toHaveBeenLastCalledWith('m1', true)
    expect(result.current).toEqual({ to: '/maps/editor/$mapId', params: { mapId: 'm1' }, label: 'Back to the map “Șomaj”', short: 'Șomaj' })
  })

  it('names an untitled map', () => {
    maps.query.mockReturnValueOnce({ data: { id: 'm1', title: '' } })
    const { result } = renderHook(() => useSeriesBackTarget('m1'))
    expect(result.current.short).toBe('Untitled map')
  })

  it('falls back to the list for a map it cannot read (unknown, someone else’s, or still loading)', () => {
    const { result } = renderHook(() => useSeriesBackTarget('not-mine'))
    expect(result.current.to).toBe('/maps/datasets')
    expect(result.current.params).toBeUndefined()
  })
})
