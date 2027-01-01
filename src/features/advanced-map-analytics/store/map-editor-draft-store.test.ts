import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { AdvancedMapAnalyticsUrlStateSchema, createDefaultAdvancedMapAnalyticsSeries } from '@/schemas/advanced-map-analytics'
import { useMapEditorDraftStore } from './map-editor-draft-store'

function openDraft(mapId: string) {
  const series = [createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly')]
  const { result } = renderHook(() => useMapEditorDraftStore(mapId, (state) => state))
  act(() => result.current.replaceDraft({ mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Buget', series }), mapDescription: '' }))
  return result
}

describe('the map editor’s draft', () => {
  beforeEach(() => sessionStorage.clear())

  it('leaves every other part of the map as the same object when only the title changes', () => {
    const draft = openDraft('map-title')
    const { mapName: titleBefore, ...before } = draft.current.mapState
    act(() => draft.current.updateMapState((state) => ({ ...state, mapName: 'Buget 2025' })))

    const { mapName, ...after } = draft.current.mapState
    expect([titleBefore, mapName]).toEqual(['Buget', 'Buget 2025'])
    for (const [part, value] of Object.entries(before)) {
      expect(after[part as keyof typeof after], part).toBe(value)
    }
  })

  it('still checks the part that changes', () => {
    const draft = openDraft('map-series')
    act(() => draft.current.updateMapState((state) => ({ ...state, series: [{ ...state.series[0]!, unit: 'lei' }] })))
    const before = draft.current.mapState.series
    act(() => draft.current.updateMapState((state) => ({ ...state, series: [{ ...before[0]!, unit: undefined }] as unknown as typeof state.series })))
    expect(before[0]).toMatchObject({ unit: 'lei' })
    expect(draft.current.mapState.series[0]).toMatchObject({ id: before[0]!.id, unit: '' })
    expect(() => act(() => draft.current.updateMapState((state) => ({ ...state, mapZoom: 99 })))).toThrow()
  })

  it('keeps what the check reads from an older version’s names', () => {
    const draft = openDraft('map-older-version')
    const older = { mapName: 'Buget', series: [], groupings: [{ id: 'metro', key: 'metro', label: 'Metro', groups: [] }], activeGroupingId: 'metro' }
    act(() => draft.current.updateMapState(older as unknown as typeof draft.current.mapState))
    expect(draft.current.mapState.activeGroupWorkspaceId).toBe('metro')
    expect(draft.current.mapState.groupWorkspaces).toHaveLength(1)
  })

  it.each([['one it can read', 8, 'Buget', '2026-12-31T10:00:00.000Z'], ['none for one it cannot', 99, '', null]])('takes up a kept draft: %s', (_name, mapZoom, mapDescription, updatedAt) => {
    const kept = { mapState: { ...AdvancedMapAnalyticsUrlStateSchema.parse({}), mapZoom }, mapDescription: 'Buget', updatedAt: '2026-12-31T10:00:00.000Z', openedTitle: null }
    sessionStorage.setItem(`ama-editor-draft:[null,"map-kept-${mapZoom}"]`, JSON.stringify({ state: kept, version: 1 }))
    const { result } = renderHook(() => useMapEditorDraftStore(`map-kept-${mapZoom}`, (state) => state))
    expect(result.current).toMatchObject({ mapDescription, updatedAt })
  })
})
