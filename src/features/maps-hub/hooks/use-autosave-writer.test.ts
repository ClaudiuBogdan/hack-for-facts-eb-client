import 'fake-indexeddb/auto'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMapLocalSnapshots } from '@/features/advanced-map-analytics/hooks/use-map-local-snapshots'
import * as maps from '@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db'
import { useAdvancedMapDatasetLocalSnapshots } from '@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-local-snapshots'
import * as series from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db'
import { createEmptyAdvancedMapDatasetDraft } from '@/features/advanced-map-datasets/types'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))

// The same edit sequence in both editors, with real snapshot stores.
async function openEditors() {
  const view = renderHook(({ title, key }) => {
    const map = useMapLocalSnapshots({
      mapId: key,
      mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: title }),
      mapDescription: '',
      currentVisibility: 'private',
    })
    const dataset = useAdvancedMapDatasetLocalSnapshots({ resourceKey: key, draft: { ...createEmptyAdvancedMapDatasetDraft(key), title } })
    return { map, dataset }
  }, { initialProps: { title: 'Saved', key: 'one' } })
  await vi.waitFor(async () => {
    await act(async () => {
      await Promise.all([maps.listLocalMapSnapshots('one'), series.listLocalDatasetSnapshots('one')])
    })
    expect(view.result.current.map.isLoading || view.result.current.dataset.isLoading).toBe(false)
  })
  return {
    ...view,
    edit: (title: string, key = 'one') => view.rerender({ title, key }),
  }
}

async function expectTitles(expected: string[]) {
  await act(async () => {
    await vi.waitFor(async () => {
      expect((await maps.listLocalMapSnapshots('one')).map((row) => row.mapState.mapName)).toEqual(expected)
      expect((await series.listLocalDatasetSnapshots('one')).map((row) => row.draft.title)).toEqual(expected)
    })
  })
}

function holdLists() {
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => { release = resolve })
  const mapList = vi.spyOn(maps, 'listLocalMapSnapshots').mockImplementationOnce(async () => { await gate; return [] })
  const seriesList = vi.spyOn(series, 'listLocalDatasetSnapshots').mockImplementationOnce(async () => { await gate; return [] })
  return async () => {
    expect(mapList).toHaveBeenCalled()
    expect(seriesList).toHaveBeenCalled()
    await act(async () => release())
  }
}

function startAutosave() {
  act(() => { vi.advanceTimersByTime(2000) })
}

describe('map and series automatic versions', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    await maps.deleteLocalMapSnapshotsDatabase()
    await series.deleteLocalDatasetSnapshotsDatabase()
  })

  it('updates only this tab’s latest version and forgets its id on a resource switch', async () => {
    const a = await openEditors()
    const b = await openEditors()
    a.edit('A')
    startAutosave()
    await expectTitles(['A'])
    b.edit('B')
    startAutosave()
    await expectTitles(['B', 'A'])
    b.edit('B again')
    startAutosave()
    await expectTitles(['B again', 'A'])
    b.edit('Saved', 'two')
    b.edit('Saved')
    b.edit('New visit')
    startAutosave()
    await expectTitles(['New visit', 'B again', 'A'])
  })

  it.each(['undo', 'new edit', 'unmount'])('drops a pending list result after %s', async (step) => {
    const view = await openEditors()
    const release = holdLists()
    const addMap = vi.spyOn(maps, 'createLocalMapSnapshot')
    const addSeries = vi.spyOn(series, 'createLocalDatasetSnapshot')
    view.edit('Old')
    startAutosave()
    if (step === 'unmount') view.unmount()
    else view.edit(step === 'undo' ? 'Saved' : 'New')
    await release()
    expect(addMap).not.toHaveBeenCalled()
    expect(addSeries).not.toHaveBeenCalled()
  })

  it('timestamps both versions before waiting for the list', async () => {
    const view = await openEditors()
    const release = holdLists()
    view.edit('Current')
    startAutosave()
    const started = new Date().toISOString()
    vi.advanceTimersByTime(500)
    await release()
    await expectTitles(['Current'])
    expect((await maps.listLocalMapSnapshots('one'))[0].updatedAt).toBe(started)
    expect((await series.listLocalDatasetSnapshots('one'))[0].updatedAt).toBe(started)
  })

  it('rechecks the writer after the update lookup, leaving both versions available for manual restore', async () => {
    const view = await openEditors()
    view.edit('Kept')
    startAutosave()
    await expectTitles(['Kept'])
    const [map] = await maps.listLocalMapSnapshots('one')
    const [dataset] = await series.listLocalDatasetSnapshots('one')
    let current = true
    const write = { timestamp: new Date().toISOString(), isCurrent: () => current }
    const mapUpdate = maps.updateLocalMapSnapshot(map.id!, { ...map, comparableHash: 'late' }, write)
    const seriesUpdate = series.updateLocalDatasetSnapshot(dataset.id!, { ...dataset, comparableHash: 'late' }, write)
    current = false
    expect(await mapUpdate).toBeNull()
    expect(await seriesUpdate).toBeNull()
    expect(await view.result.current.map.restoreSnapshot(map.id!)).toEqual(map)
    expect(await view.result.current.dataset.restoreSnapshot(dataset.id!)).toEqual(dataset)
  })
})
