import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { mapViewerUatNamesQueryOptions } from '../model/map-viewer-uat-names'
import { mapViewerWarmGeometry, mapViewerWarmViewOf, publicMapViewTypeOf, warmMapViewerCode, warmMapViewerGeometry } from './map-viewer-warmup'

const quietImport = vi.hoisted(() => vi.fn(async () => ({})))
vi.mock('@/lib/chunk-recovery', () => ({ quietImport }))

describe("the public map route's warm-up (Astra 12)", () => {
  beforeEach(() => quietImport.mockClear())

  it("loads the viewer's map chunk for the map view only", async () => {
    await warmMapViewerCode('analysis')
    await warmMapViewerCode('table')
    expect(quietImport).not.toHaveBeenCalled()
    await warmMapViewerCode('map')
    expect(quietImport).toHaveBeenCalledTimes(1)
  })

  it("reads the shapes the view draws: the map its units and the counties, the table and analysis the units' names", () => {
    expect(mapViewerWarmGeometry('map', 'UAT')).toEqual(['UAT', 'County'])
    expect(mapViewerWarmGeometry('map', 'County')).toEqual(['County'])
    expect(mapViewerWarmGeometry('table', 'UAT')).toEqual(['UAT'])
    expect(mapViewerWarmGeometry('analysis', 'County')).toEqual(['County'])
    // Not before the map's type is known: no UAT shapes for a county map.
    expect(mapViewerWarmGeometry('map', undefined)).toEqual([])
  })

  it('warms no shapes for the table or the analysis when the page already holds the names (Astra r2 4)', () => {
    const client = new QueryClient()
    const prefetch = vi.spyOn(client, 'prefetchQuery').mockResolvedValue()
    warmMapViewerGeometry(client, 'analysis', 'UAT')
    expect(prefetch).toHaveBeenCalledTimes(1)
    prefetch.mockClear()
    // The server's read of the names (a Table it rendered), hydrated: the same key the views read.
    client.setQueryData(mapViewerUatNamesQueryOptions('UAT').queryKey, [['155243', 'Municipiu Timișoara', 'Timiș']])
    warmMapViewerGeometry(client, 'analysis', 'UAT')
    warmMapViewerGeometry(client, 'table', 'UAT')
    expect(prefetch).not.toHaveBeenCalled()
    // The map draws the shapes: still warmed.
    warmMapViewerGeometry(client, 'map', 'UAT')
    expect(prefetch).toHaveBeenCalledTimes(2)
  })

  it("reads the view and the map's type as the page does", () => {
    expect([mapViewerWarmViewOf('table'), mapViewerWarmViewOf('analysis'), mapViewerWarmViewOf('bogus'), mapViewerWarmViewOf(undefined)]).toEqual([
      'table',
      'analysis',
      'map',
      'map',
    ])
    expect(publicMapViewTypeOf({ snapshot: { state: { mapViewType: 'County' } } })).toBe('County')
    expect(publicMapViewTypeOf({ lastSnapshot: { config: { mapViewType: 'UAT' } } })).toBe('UAT')
    expect(publicMapViewTypeOf({ title: 'no type saved' })).toBe('UAT')
    expect(publicMapViewTypeOf(undefined)).toBeUndefined()
  })
})
