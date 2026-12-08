import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  DRAFTS,
  MAPS,
  MY_SERIES,
  NOW,
  SHARED_SERIES,
  manyMaps,
  manySeries,
  type LocalDraft,
  type MapSummary,
  type MapVisibility,
  type SeriesContent,
  type SeriesSummary,
  type SeriesVisibility,
} from './pages.model'

/**
 * The prototype's "server" and "browser storage": the fixtures, plus what was deleted, added and changed in this
 * session. Nothing leaves the page; „reia datele” in the switch puts everything back.
 */

interface Changes {
  readonly removed: ReadonlySet<string>
  readonly addedMaps: readonly MapSummary[]
  readonly addedSeries: readonly SeriesSummary[]
  readonly addedDrafts: readonly LocalDraft[]
  readonly mapPatches: Readonly<Record<string, Partial<MapSummary>>>
  readonly seriesPatches: Readonly<Record<string, Partial<SeriesSummary>>>
  readonly draftPatches: Readonly<Record<string, Partial<LocalDraft>>>
  /** Saved series' values (the server) and drafts' values (this browser), once touched in this session. */
  readonly contents: Readonly<Record<string, SeriesContent>>
  readonly counter: number
}

const START: Changes = {
  removed: new Set(),
  addedMaps: [],
  addedSeries: [],
  addedDrafts: [],
  mapPatches: {},
  seriesPatches: {},
  draftPatches: {},
  contents: {},
  counter: 0,
}

/** A clock that moves on from the prototype's fixed "now", so a save reads „azi, 18:01” and sorts first. */
function later(counter: number) {
  return new Date(Date.parse(NOW) + (counter + 1) * 60_000).toISOString()
}

function useStoreValue() {
  const [changes, setChanges] = useState<Changes>(START)

  return useMemo(() => {
    const patchMap = (id: string, patch: Partial<MapSummary>) =>
      setChanges((current) => ({ ...current, mapPatches: { ...current.mapPatches, [id]: { ...current.mapPatches[id], ...patch } } }))
    const patchSeries = (id: string, patch: Partial<SeriesSummary>) =>
      setChanges((current) => ({ ...current, seriesPatches: { ...current.seriesPatches, [id]: { ...current.seriesPatches[id], ...patch } } }))
    const remove = (id: string) => setChanges((current) => ({ ...current, removed: new Set([...current.removed, id]) }))
    const restore = (id: string) =>
      setChanges((current) => {
        const removed = new Set(current.removed)
        removed.delete(id)
        return { ...current, removed }
      })

    // `fixtures`: 'none' is the empty account (only what this session added), 'many' the long lists.
    type Fixtures = 'normal' | 'none' | 'many'
    const listMaps = (fixtures: Fixtures): readonly MapSummary[] =>
      [...changes.addedMaps, ...(fixtures === 'none' ? [] : fixtures === 'many' ? manyMaps() : MAPS)]
        .filter((map) => !changes.removed.has(map.id))
        .map((map) => ({ ...map, ...changes.mapPatches[map.id] }))

    const listSeries = (fixtures: Fixtures): readonly SeriesSummary[] =>
      [...changes.addedSeries, ...(fixtures === 'none' ? [] : fixtures === 'many' ? manySeries() : MY_SERIES)]
        .filter((series) => !changes.removed.has(series.id))
        .map((series) => ({ ...series, ...changes.seriesPatches[series.id] }))

    const listDrafts = (fixtures: Fixtures): readonly LocalDraft[] =>
      [...changes.addedDrafts, ...(fixtures === 'none' ? [] : DRAFTS)]
        .filter((draft) => !changes.removed.has(draft.id))
        .map((draft) => ({ ...draft, ...changes.draftPatches[draft.id] }))
        // A draft nobody typed into is not worth a row (today's every "Create" mints one, R13-C4).
        .filter((draft) => draft.title.trim() !== '' || draft.rowCount > 0)

    const findSeries = (id: string) => [...listSeries('normal'), ...listSeries('many'), ...SHARED_SERIES].find((series) => series.id === id)
    const findMap = (id: string) => [...listMaps('normal'), ...listMaps('many')].find((map) => map.id === id)
    const findDraft = (id: string) =>
      [...changes.addedDrafts, ...DRAFTS].filter((draft) => !changes.removed.has(draft.id)).map((draft) => ({ ...draft, ...changes.draftPatches[draft.id] })).find((draft) => draft.id === id)

    return {
      changes,
      reset: () => setChanges(START),
      listMaps,
      listSeries,
      listShared: (fixtures: Fixtures) => (fixtures === 'none' ? [] : SHARED_SERIES),
      listDrafts,
      findSeries,
      findMap,
      findDraft,
      content: (id: string): SeriesContent | undefined => changes.contents[id],
      remove,
      restore,
      renameMap: (id: string, title: string) => patchMap(id, { title }),
      setMapVisibility: (id: string, state: MapVisibility) => patchMap(id, { state, publicId: state === 'public' ? `P${id}` : null }),
      setSeriesVisibility: (id: string, visibility: SeriesVisibility) => patchSeries(id, { visibility }),
      copyMap: (map: MapSummary): string => {
        const id = `${map.id}-copie-${changes.counter + 1}`
        setChanges((current) => ({
          ...current,
          counter: current.counter + 1,
          addedMaps: [{ ...map, id, title: `${map.title} (copie)`, state: 'private', publicId: null, snapshotCount: 1, updatedAt: later(current.counter) }, ...current.addedMaps],
        }))
        return id
      },
      newMap: (): string => {
        const id = `m-nou-${changes.counter + 1}`
        setChanges((current) => ({
          ...current,
          counter: current.counter + 1,
          addedMaps: [{ id, title: 'Hartă fără titlu', state: 'private', publicId: null, snapshotCount: 0, updatedAt: later(current.counter) }, ...current.addedMaps],
        }))
        return id
      },
      /** A new, empty draft id: listed only once something is typed into it. */
      newDraftId: (): string => {
        const id = `d-nou-${changes.counter + 1}`
        setChanges((current) => ({ ...current, counter: current.counter + 1 }))
        return id
      },
      /** A copy of a saved series is a local draft until it is saved (as today's clone handoff). */
      /** Without `content` (a series not opened in this session) the editor reads the values of `copyOf`. */
      copySeriesToDraft: (series: SeriesSummary, content?: SeriesContent): string => {
        const id = `d-copie-${changes.counter + 1}`
        const title = `${series.title} (copie)`
        setChanges((current) => ({
          ...current,
          counter: current.counter + 1,
          addedDrafts: [{ id, title, unit: series.unit, rowCount: series.rowCount, updatedAt: later(current.counter), copyOf: series.id }, ...current.addedDrafts],
          contents: content ? { ...current.contents, [id]: { ...content, title, visibility: 'private' } } : current.contents,
        }))
        return id
      },
      /** Every edit of a draft is kept in "this browser" at once, so a reload or a leave loses nothing (R13-C4). */
      keepDraft: (id: string, content: SeriesContent) =>
        setChanges((current) => {
          const known = [...current.addedDrafts, ...DRAFTS].some((draft) => draft.id === id)
          const summary = { title: content.title, unit: content.unit, rowCount: Object.keys(content.values).length, updatedAt: later(current.counter) }
          return {
            ...current,
            counter: current.counter + 1,
            addedDrafts: known ? current.addedDrafts : [{ id, ...summary }, ...current.addedDrafts],
            draftPatches: known ? { ...current.draftPatches, [id]: { ...current.draftPatches[id], ...summary } } : current.draftPatches,
            contents: { ...current.contents, [id]: content },
          }
        }),
      /** Saves a draft as a new series: the draft leaves the list, the series joins it. */
      saveDraft: (draftId: string, content: SeriesContent): string => {
        const id = `s-${draftId}`
        setChanges((current) => ({
          ...current,
          counter: current.counter + 1,
          removed: new Set([...current.removed, draftId]),
          addedSeries: [
            {
              id,
              publicId: content.visibility === 'private' ? null : `P${id}`,
              title: content.title,
              unit: content.unit,
              description: content.description,
              visibility: content.visibility,
              rowCount: Object.keys(content.values).length,
              referenceCount: 0,
              createdAt: later(current.counter),
              updatedAt: later(current.counter),
            },
            ...current.addedSeries,
          ],
          contents: { ...current.contents, [id]: content },
        }))
        return id
      },
      saveSeries: (id: string, content: SeriesContent) =>
        setChanges((current) => ({
          ...current,
          counter: current.counter + 1,
          seriesPatches: {
            ...current.seriesPatches,
            [id]: {
              ...current.seriesPatches[id],
              title: content.title,
              unit: content.unit,
              description: content.description,
              visibility: content.visibility,
              rowCount: Object.keys(content.values).length,
              updatedAt: later(current.counter),
            },
          },
          contents: { ...current.contents, [id]: content },
        })),
    }
  }, [changes])
}

export type Store = ReturnType<typeof useStoreValue>

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: Readonly<{ children: ReactNode }>) {
  const store = useStoreValue()
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore outside StoreProvider')
  return store
}
