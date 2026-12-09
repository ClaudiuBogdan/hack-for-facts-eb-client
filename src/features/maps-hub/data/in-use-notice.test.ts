import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { AdvancedMapDatasetsApiError } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api'
import { announceInUse, announceSeriesDeleteFailure, useInUseNotice } from './in-use-notice'

const sonner = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))
vi.mock('sonner', () => ({ toast: sonner.toast }))

const refusal = (mapIds: readonly string[]) =>
  new AdvancedMapDatasetsApiError('Dataset is used by Hartă străină', 409, undefined, { referencingMaps: mapIds.map((mapId) => ({ mapId })) }, 'DatasetInUseError')

afterEach(() => {
  vi.clearAllMocks()
})

describe('the in-use notice', () => {
  it('a refusal with no hub on screen becomes a toast; with the hub, the dialog', () => {
    announceInUse({ series: { id: 'd1', title: 'Sate' }, mapIds: ['m1'] })
    expect(sonner.toast.error).toHaveBeenCalledWith("“Sate” wasn't deleted: a map uses it.")

    sonner.toast.error.mockClear()
    const { result, unmount } = renderHook(() => useInUseNotice())
    expect(result.current.notice).toBeNull()
    act(() => announceInUse({ series: { id: 'd1', title: 'Sate' }, mapIds: ['m1'] }))
    expect(result.current.notice).toEqual({ series: { id: 'd1', title: 'Sate' }, mapIds: ['m1'] })
    expect(sonner.toast.error).not.toHaveBeenCalled()

    act(() => result.current.clear())
    expect(result.current.notice).toBeNull()
    unmount()
  })

  it('a notice the hub never showed is gone once the hub leaves', () => {
    const first = renderHook(() => useInUseNotice())
    act(() => announceInUse({ series: { id: 'd2', title: 'Zone' }, mapIds: [] }))
    first.unmount()
    const second = renderHook(() => useInUseNotice())
    expect(second.result.current.notice).toBeNull()
    second.unmount()
  })

  it('a failed series delete: the refusal opens the dialog with the map ids only', () => {
    const { result, unmount } = renderHook(() => useInUseNotice())
    act(() => announceSeriesDeleteFailure({ series: { id: 'd3', title: 'Sate' }, error: refusal(['m1', 'm9']) }))
    expect(result.current.notice).toEqual({ series: { id: 'd3', title: 'Sate' }, mapIds: ['m1', 'm9'] })
    expect(sonner.toast.error).not.toHaveBeenCalled()
    unmount()
  })

  it('any other failure is worded by its kind, never the API’s message', () => {
    announceSeriesDeleteFailure({ series: { id: 'd4', title: 'Sate' }, error: new AdvancedMapDatasetsApiError('Internal error at db', 500) })
    expect(sonner.toast.error).toHaveBeenLastCalledWith("“Sate” wasn't deleted. Try again.")
    announceSeriesDeleteFailure({ series: { id: 'd4', title: 'Sate' }, error: new TypeError('Failed to fetch') })
    expect(sonner.toast.error).toHaveBeenLastCalledWith('“Sate” may not have been deleted: the connection was interrupted. Check the list and try again.')
    announceSeriesDeleteFailure({ series: { id: 'd4', title: 'Sate' }, error: new ApiAuthRequiredError() })
    expect(sonner.toast.error).toHaveBeenLastCalledWith('Sign in again to delete the series.')
    for (const [message] of sonner.toast.error.mock.calls) {
      expect(String(message)).not.toMatch(/Internal error|Failed to fetch/)
    }
  })
})
