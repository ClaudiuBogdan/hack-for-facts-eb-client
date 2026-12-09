import { act, renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAdvancedMapDatasetDraftStorageKey, migrateAdvancedMapDatasetDraftStorage } from './dataset-editor-draft-store'
import { discardLocalDraft, listLocalDrafts, useLocalDrafts } from './local-drafts'

const snapshots = vi.hoisted(() => ({ clearLocalDatasetSnapshots: vi.fn(() => Promise.resolve()) }))
vi.mock('@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...snapshots,
}))

const draftKey = (userId: string, draftId: string) => getAdvancedMapDatasetDraftStorageKey(JSON.stringify([userId, `draft:${draftId}`]))

const filled = (sirutaCode: string) => ({ sirutaCode, valueNumber: '12,5', valueJson: null })

const persisted = ({ title, rows, updatedAt = '2026-12-08T10:00:00Z' }: { title: string; rows: readonly unknown[]; updatedAt?: string }) =>
  JSON.stringify({ state: { title, rows, updatedAt }, version: 1 })

beforeEach(() => {
  window.localStorage.clear()
  window.sessionStorage.clear()
})

afterEach(() => {
  window.localStorage.clear()
  vi.clearAllMocks()
})

describe('local drafts', () => {
  it('lists only this account’s drafts that hold something', () => {
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [filled('100004')] }))
    localStorage.setItem(draftKey('u1', 'b'), persisted({ title: '', rows: [] }))
    localStorage.setItem(draftKey('u2', 'c'), persisted({ title: 'Alt cont', rows: [] }))
    expect(listLocalDrafts('u1').map((draft) => draft.draftId)).toEqual(['a'])
    expect(listLocalDrafts('u1')[0]).toEqual({ draftId: 'a', title: 'Șomaj', valueCount: 1, updatedAt: '2026-12-08T10:00:00Z' })
  })

  it('a draft with values but no title is listed; a saved series’ edits and broken entries are not', () => {
    localStorage.setItem(draftKey('u1', 'untitled'), persisted({ title: '  ', rows: [filled('1'), filled('2')] }))
    localStorage.setItem(getAdvancedMapDatasetDraftStorageKey(JSON.stringify(['u1', 'dataset:d1'])), persisted({ title: 'Salvată', rows: [] }))
    localStorage.setItem(draftKey('u1', 'broken'), '{not json')
    expect(listLocalDrafts('u1')).toEqual([{ draftId: 'untitled', title: '', valueCount: 2, updatedAt: '2026-12-08T10:00:00Z' }])
  })

  it('a draft with only a unit, a description or long text is listed, untitled', () => {
    for (const [draftId, extra] of [
      ['unit', { unit: 'lei' }],
      ['described', { description: 'Rata șomajului' }],
      ['long', { markdown: 'Sursa: INS' }],
      ['blank', { unit: ' ', description: '', markdown: '' }],
    ] as const) {
      localStorage.setItem(draftKey('u1', draftId), JSON.stringify({ state: { title: '', rows: [], updatedAt: '2026-12-08T10:00:00Z', ...extra }, version: 1 }))
    }
    expect(listLocalDrafts('u1').map((draft) => [draft.draftId, draft.title]).sort()).toEqual([
      ['described', ''],
      ['long', ''],
      ['unit', ''],
    ])
  })

  it('lists the latest change first', () => {
    localStorage.setItem(draftKey('u1', 'old'), persisted({ title: 'Veche', rows: [], updatedAt: '2026-12-01T10:00:00Z' }))
    localStorage.setItem(draftKey('u1', 'new'), persisted({ title: 'Nouă', rows: [], updatedAt: '2026-12-08T10:00:00Z' }))
    expect(listLocalDrafts('u1').map((draft) => draft.title)).toEqual(['Nouă', 'Veche'])
  })

  it('saving a draft moves it out of the list', () => {
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [filled('100004')] }))
    migrateAdvancedMapDatasetDraftStorage(JSON.stringify(['u1', 'draft:a']), JSON.stringify(['u1', 'dataset:d1']))
    expect(localStorage.getItem(draftKey('u1', 'a'))).toBeNull()
    expect(sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(JSON.stringify(['u1', 'dataset:d1'])))).toContain('Șomaj')
    expect(listLocalDrafts('u1')).toEqual([])
  })

  it('the server sees no drafts', () => {
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [] }))
    let seen: readonly unknown[] = ['not rendered']
    function Probe() {
      seen = useLocalDrafts('u1')
      return null
    }
    renderToString(createElement(Probe))
    expect(seen).toEqual([])
  })

  it('discarding removes the draft and its local snapshots, and this tab re-reads without a storage event', async () => {
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [] }))
    const { result } = renderHook(() => useLocalDrafts('u1'))
    expect(result.current.map((draft) => draft.draftId)).toEqual(['a'])

    await act(async () => discardLocalDraft({ userId: 'u1', draftId: 'a' }))

    expect(localStorage.getItem(draftKey('u1', 'a'))).toBeNull()
    expect(snapshots.clearLocalDatasetSnapshots).toHaveBeenCalledWith(JSON.stringify(['u1', 'draft:a']))
    expect(result.current).toEqual([])
  })

  it('another tab’s change arrives through the storage event', () => {
    const { result } = renderHook(() => useLocalDrafts('u1'))
    expect(result.current).toEqual([])
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Din alt tab', rows: [] }))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: draftKey('u1', 'a') }))
    })
    expect(result.current.map((draft) => draft.title)).toEqual(['Din alt tab'])
  })

  it('a failed snapshot clean-up still discards the draft', async () => {
    snapshots.clearLocalDatasetSnapshots.mockRejectedValueOnce(new Error('IndexedDB closed'))
    localStorage.setItem(draftKey('u1', 'a'), persisted({ title: 'Șomaj', rows: [] }))
    await expect(discardLocalDraft({ userId: 'u1', draftId: 'a' })).resolves.toBeUndefined()
    expect(listLocalDrafts('u1')).toEqual([])
  })
})
