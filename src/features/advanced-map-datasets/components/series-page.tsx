import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useBlocker, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { plural, t } from '@lingui/core/macro'
import { useAuth } from '@/lib/auth'
import { isAuthRequired } from '@/lib/api/auth-required'
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene'
import { MapsFailedScene, MapsMissingScene } from '@/features/advanced-map-analytics/components/maps-state-scenes'
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport'
import { ConfirmDeleteDialog } from '@/features/maps-hub/components/confirm-delete-dialog'
import { DotLoader, type SaveState } from '@/features/maps-hub/components/maps-parts'
import { isDatasetInUseError } from '@/features/maps-hub/data/dataset-in-use'
import { markPrivateRefused } from '@/features/maps-hub/data/private-lock'
import { holdDraftDiscard, holdSeriesDelete } from '@/features/maps-hub/held-delete/hold-series-delete'
import { useHeldDeleteFlush } from '@/features/maps-hub/held-delete/use-held-delete-flush'
import { useStartMapWithSeries } from '@/features/maps-hub/hooks/use-start-map-with-series'
import { useMapsLangSearch, type SeriesPageSearch } from '@/features/maps-hub/navigation/maps-search'
import { commitFocusedField } from '@/features/maps-hub/utils/commit-focused-field'
import type { AdvancedMapDatasetDetail } from '../api/schemas'
import { useAdvancedMapDatasetDraftHistory } from '../hooks/use-advanced-map-dataset-draft-history'
import { useAdvancedMapDatasetEditorInitialState } from '../hooks/use-advanced-map-dataset-editor-initial-state'
import { useAdvancedMapDatasetLocalSnapshots } from '../hooks/use-advanced-map-dataset-local-snapshots'
import { useAdvancedMapDatasetStorageFallbackWarning } from '../hooks/use-advanced-map-dataset-storage-fallback-warning'
import { useAdvancedMapDatasetUatDirectoryQuery, type AdvancedMapDatasetUatDirectory } from '../hooks/use-advanced-map-dataset-uat-directory'
import {
  useAdvancedMapDatasetOwnerDetailQuery,
  useCreateAdvancedMapDatasetMutation,
  useReplaceAdvancedMapDatasetRowsMutation,
  useUpdateAdvancedMapDatasetMetadataMutation,
} from '../hooks/use-advanced-map-datasets'
import { useSeriesBackTarget, type SeriesBackTarget } from '../hooks/use-series-back-target'
import { useSeriesShortcuts } from '../hooks/use-series-shortcuts'
import { useVisibleRows, type GridFilters } from '../hooks/use-visible-rows'
import { setResumeBarrier } from '@/features/maps-hub/utils/resume-barrier'
import { migrateLocalDatasetSnapshotsResourceKey } from '../local-snapshots/local-dataset-snapshots-db'
import { consumeDatasetCloneHandoff, createDatasetCloneHandoff } from '../store/dataset-clone-handoff'
import {
  draftHoldsSomething,
  forgetAdvancedMapDatasetDraft,
  getDatasetEditorDraft,
  migrateAdvancedMapDatasetDraftStorage,
  useDatasetEditorDraftStore,
} from '../store/dataset-editor-draft-store'
import {
  createEmptyAdvancedMapDatasetDraft,
  mapDatasetDetailToDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraftRow,
  type AdvancedMapDatasetJsonItem,
  type AdvancedMapDatasetSavePayload,
} from '../types'
import { serializeAdvancedMapDatasetRowsToClipboardTsv } from '../utils/clipboard'
import { getAdvancedMapDatasetCopyTitle } from '@/features/maps-hub/utils/copy-title'
import {
  countAdvancedMapDatasetChangedRows,
  createComparableAdvancedMapDatasetDraftHash,
  createComparableAdvancedMapDatasetRowsHash,
  getAdvancedMapDatasetExportFileName,
  getAdvancedMapDatasetRowNumberText,
  hydrateAdvancedMapDatasetDraftWithReferenceRows,
  serializeAdvancedMapDatasetRowsToCsv,
  serializeAdvancedMapDatasetToJson,
  stripEmptyDraftRows,
  validateAdvancedMapDatasetDraftForSave,
} from '../utils/draft'
import type { ImportLine } from '../utils/import-rows'
import { isInvalidValue, readNumber } from '../utils/read-number'
import { SeriesBar, SeriesBarShell, SeriesBarTitle } from './series-bar'
import { SeriesDetailsSheet, type SeriesMetadata } from './series-details-sheet'
import { SeriesHistoryDialog } from './series-history-dialog'
import { SeriesImportDialog } from './series-import-dialog'
import { SeriesLeaveDialog } from './series-leave-dialog'
import { SeriesNoteDialog } from './series-note-dialog'
import { SeriesValuesBar } from './series-values-bar'
import { SeriesValuesGrid } from './series-values-grid'

// The Map view carries the whole map workspace: loaded only when it is opened.
const DatasetEditorMapPreview = lazy(() => import('./dataset-editor-map-preview').then((module) => ({ default: module.DatasetEditorMapPreview })))

export interface SeriesPageViewport {
  readonly mapZoomOverride?: number
  readonly mapCenterOverride?: [number, number]
  readonly onMapViewportChange?: (viewport: PublicMapViewport) => void
}

interface SeriesPageProps {
  readonly mode: 'new' | 'edit'
  /** `draft:<id>` for a new series, `dataset:<id>` for a saved one (the account is added here). */
  readonly resource: string
  readonly datasetId?: string
  readonly search: SeriesPageSearch
  readonly onSearch: (patch: Partial<SeriesPageSearch>) => void
  readonly viewport: SeriesPageViewport
}

// ---------------------------------------------------------------------------------------------------------------------
// The draft, as plain functions.

/** The rows that hold a value or a note. */
function filledCodes(rows: readonly AdvancedMapDatasetDraftRow[]): ReadonlySet<string> {
  return new Set(stripEmptyDraftRows(rows).map((row) => row.sirutaCode))
}

/** A new series worth keeping: a title, a unit, a text or a value (`draftHoldsSomething` reads the stored shape). */
function holdsSomething(draft: AdvancedMapDatasetDraft): boolean {
  return draftHoldsSomething({ ...draft, rows: stripEmptyDraftRows(draft.rows) })
}

/** The rows through `update`; the rows it returns unchanged keep their identity (the grid's memo rows depend on it). */
function updateRows(draft: AdvancedMapDatasetDraft, update: (row: AdvancedMapDatasetDraftRow) => AdvancedMapDatasetDraftRow): AdvancedMapDatasetDraft {
  let changed = false
  const rows = draft.rows.map((row) => {
    const next = update(row)
    if (next !== row) changed = true
    return next
  })
  return changed ? { ...draft, rows, rowsBySirutaCode: Object.fromEntries(rows.map((row) => [row.sirutaCode, row])) } : draft
}

/** A row with a value: every text field that holds it is set, so a cleared value never comes back from another. */
function withValue(row: AdvancedMapDatasetDraftRow, text: string): AdvancedMapDatasetDraftRow {
  return {
    ...row,
    valueNumber: text,
    value: text,
    rawValue: text,
    valueText: text,
    parsedNumericValue: readNumber({ text })?.value ?? null,
    isEmpty: text.trim() === '' && row.valueJson === null,
    source: 'manual',
    importedFrom: 'manual',
    validationMessage: null,
    validationError: null,
  }
}

/** A row with a note; the payload draft goes, so it cannot override the note. */
function withNote(row: AdvancedMapDatasetDraftRow, note: AdvancedMapDatasetJsonItem | null): AdvancedMapDatasetDraftRow {
  return { ...row, valueJson: note, payloadDraft: null, payloadValidationMessage: null }
}

function withMetadata(draft: AdvancedMapDatasetDraft, patch: Partial<SeriesMetadata>): AdvancedMapDatasetDraft {
  const next = { ...draft, ...patch }
  return {
    ...next,
    metadata: { ...draft.metadata, title: next.title, unit: next.unit, description: next.description, markdown: next.markdown, markdownText: next.markdown, visibility: next.visibility },
  }
}

/** The copy „Creează o copie” hands to a new draft: private, „… (copie)”, no saved ids. */
function copyOf(draft: AdvancedMapDatasetDraft): AdvancedMapDatasetDraft {
  const title = draft.title.trim() === '' ? '' : getAdvancedMapDatasetCopyTitle(draft.title)
  return { ...withMetadata(draft, { title, visibility: 'private' }), resourceKey: 'clone', draftId: null, datasetId: null, publicId: null, updatedAt: new Date().toISOString() }
}

/** What a leave would lose: rows whose value or note differs from the saved series, and changed details. */
function countChanges(saved: AdvancedMapDatasetDraft, draft: AdvancedMapDatasetDraft): number {
  const fields = (['title', 'unit', 'description', 'markdown'] as const).filter((field) => saved[field].trim() !== draft[field].trim()).length
  return countAdvancedMapDatasetChangedRows(saved.rows, draft.rows) + fields + (saved.visibility === draft.visibility ? 0 : 1)
}

/** How widely each visibility shows a series: a save that lowers it narrows who sees it. */
const VISIBILITY_REACH = { private: 0, unlisted: 1, public: 2 } as const

/** A stamp after `iso` and after now: a draft stamped so wins over the server's version stamped `iso`. */
function laterThan(iso: string): string {
  const after = new Date(iso).getTime() + 1
  return new Date(Number.isFinite(after) ? Math.max(Date.now(), after) : Date.now()).toISOString()
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

// The notices that name a series.
const draftKept = (title: string) => t`The draft “${title}” stays in this browser, in Data series.`
const seriesSaved = (title: string) => t`The series “${title}” is saved.`

// ---------------------------------------------------------------------------------------------------------------------

/**
 * The data series page, new (`/maps/datasets/new?draftId=`) and saved (`/maps/datasets/$id`): the account, the series
 * and the UAT list are read and the draft is set up here; the editor opens once the draft has its rows.
 */
export function SeriesPage({ mode, resource, datasetId, search, onSearch, viewport }: SeriesPageProps) {
  const { isLoaded, isSignedIn, user } = useAuth()
  const userId = user?.id ?? null
  const resourceKey = JSON.stringify([userId, resource])
  const back = useSeriesBackTarget(search.from)
  useHeldDeleteFlush()
  useAdvancedMapDatasetStorageFallbackWarning()

  const directoryQuery = useAdvancedMapDatasetUatDirectoryQuery()
  const directory = directoryQuery.data
  const datasetQuery = useAdvancedMapDatasetOwnerDetailQuery(datasetId ?? '', mode === 'edit' && datasetId !== undefined)
  const draft = useDatasetEditorDraftStore(resourceKey, (state) => state)
  const replaceDraft = useDatasetEditorDraftStore(resourceKey, (state) => state.replaceDraft)
  const [editResolved, setEditResolved] = useState(false)
  const [cloneExpired, setCloneExpired] = useState(false)

  // Every row of the UAT list in the draft (storage keeps only the filled ones), the names as the list has them.
  useEffect(() => {
    if (!directory || draft.rows.length === 0) return
    const hydrated = hydrateAdvancedMapDatasetDraftWithReferenceRows(draft, directory.rows)
    if (hydrated !== draft) replaceDraft(hydrated)
  }, [draft, directory, replaceDraft])

  // A new series starts from the UAT list, or from the copy its link hands over (once: a draft edited or copied in an
  // earlier visit has spent its link). Strict Mode replays this effect: remember which draft and link were set up.
  const cloneRef = search.cloneRef
  const initialized = useRef<string | null>(null)
  useEffect(() => {
    if (mode !== 'new' || !isLoaded || !isSignedIn || !directory || directory.rows.length === 0 || draft.rows.length > 0) return
    const key = JSON.stringify([resourceKey, cloneRef ?? null])
    if (initialized.current === key) return
    initialized.current = key
    const empty = createEmptyAdvancedMapDatasetDraft(resourceKey, directory.rows)
    if (cloneRef && draft.updatedAt === null) {
      const copy = consumeDatasetCloneHandoff(cloneRef)
      if (copy) replaceDraft(hydrateAdvancedMapDatasetDraftWithReferenceRows({ ...copy, resourceKey }, directory.rows))
      else {
        setCloneExpired(true)
        replaceDraft(empty)
      }
    } else {
      // A restored draft without values arrives with no rows: its details stay.
      replaceDraft({ ...draft, rows: empty.rows, rowsBySirutaCode: empty.rowsBySirutaCode })
    }
  }, [cloneRef, directory, draft, isLoaded, isSignedIn, mode, replaceDraft, resourceKey])

  const ready =
    mode === 'new'
      ? isLoaded && isSignedIn && directory !== undefined && directory.rows.length > 0 && draft.rows.length >= directory.rows.length
      : editResolved

  const snapshots = useAdvancedMapDatasetLocalSnapshots({ resourceKey, draft, enabled: isLoaded && isSignedIn && draft.rows.length > 0, isBaselineReady: ready })

  useAdvancedMapDatasetEditorInitialState({
    mode,
    resourceKey,
    datasetQueryData: datasetQuery.data,
    referenceRows: directory?.rows ?? NO_ROWS,
    isDatasetQueryFetching: datasetQuery.isFetching,
    draft,
    draftUpdatedAt: draft.updatedAt,
    isLoaded,
    isSignedIn,
    setDraft: replaceDraft,
    setBaselineFromHash: snapshots.setBaselineFromHash,
    setIsInitialStateResolved: setEditResolved,
  })

  const savedTitle = mode === 'edit' ? (datasetQuery.data?.title ?? '') : draft.title.trim()
  const frame = (body: ReactNode) => (
    <>
      <SeriesBarShell back={back}>
        <SeriesBarTitle title={savedTitle || (mode === 'new' ? t`New series` : '')} />
      </SeriesBarShell>
      {body}
    </>
  )

  if (isLoaded && !isSignedIn) {
    return (
      <MapsSignInScene
        title={t`Sign in to edit your data series`}
        lede={t`Upload your own figures by locality and draw them on a map. They stay private until you choose to publish them.`}
      />
    )
  }
  if (mode === 'edit' && datasetQuery.error) {
    // The API answers 404 alike for an unknown series and for another account's, and 400 for an id that cannot be one.
    return [400, 403, 404].includes(datasetQuery.error.status) ? (
      <MapsMissingScene
        title={t`This data series isn't among yours`}
        lede={t`It may have been deleted, or the link is wrong or leads to someone else's series. Your series, and drafts, are all in the list.`}
        list="series"
      />
    ) : (
      <MapsFailedScene title={t`We couldn't load the data series`} onRetry={() => void datasetQuery.refetch()} />
    )
  }
  if (directoryQuery.error) {
    return <MapsFailedScene title={t`We couldn't load the list of localities`} onRetry={() => void directoryQuery.refetch()} />
  }
  if (!ready || !directory || userId === null) {
    return frame(<DotLoader label={directory ? t`Loading the series` : t`Loading the list of UATs`} className="py-24" />)
  }

  return (
    <SeriesEditor
      key={resourceKey}
      mode={mode}
      resource={resource}
      resourceKey={resourceKey}
      userId={userId}
      datasetId={datasetId}
      saved={mode === 'edit' ? (datasetQuery.data ?? null) : null}
      draft={draft}
      replaceDraft={replaceDraft}
      directory={directory}
      back={back}
      search={search}
      onSearch={onSearch}
      viewport={viewport}
      snapshots={snapshots}
      cloneExpired={cloneExpired}
    />
  )
}

const NO_ROWS: AdvancedMapDatasetUatDirectory['rows'] = []

// ---------------------------------------------------------------------------------------------------------------------

function SeriesEditor({
  mode,
  resource,
  resourceKey,
  userId,
  datasetId,
  saved,
  draft,
  replaceDraft,
  directory,
  back,
  search,
  onSearch,
  viewport,
  snapshots,
  cloneExpired,
}: Readonly<{
  mode: 'new' | 'edit'
  resource: string
  resourceKey: string
  userId: string
  datasetId: string | undefined
  /** The saved series as the server has it; null for a new one. */
  saved: AdvancedMapDatasetDetail | null
  draft: AdvancedMapDatasetDraft
  replaceDraft: (draft: AdvancedMapDatasetDraft) => void
  directory: AdvancedMapDatasetUatDirectory
  back: SeriesBackTarget
  search: SeriesPageSearch
  onSearch: (patch: Partial<SeriesPageSearch>) => void
  viewport: SeriesPageViewport
  snapshots: ReturnType<typeof useAdvancedMapDatasetLocalSnapshots>
  cloneExpired: boolean
}>) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const lang = useMapsLangSearch()
  const startMap = useStartMapWithSeries()
  const createSeries = useCreateAdvancedMapDatasetMutation()
  const replaceRows = useReplaceAdvancedMapDatasetRowsMutation()
  const updateMetadata = useUpdateAdvancedMapDatasetMetadataMutation()
  const history = useAdvancedMapDatasetDraftHistory({ resourceKey, draft, replaceDraft })
  const { commitDraftChange } = history
  const isNew = mode === 'new'
  const readDraft = useCallback(() => getDatasetEditorDraft(resourceKey), [resourceKey])

  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const pendingRestore = useRef<{ readonly revision: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const [titleError, setTitleError] = useState(false)
  const [noteFor, setNoteFor] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [jumpTo, setJumpTo] = useState<string | null>(null)
  const latest = useRef<{ readonly save: () => Promise<boolean>; readonly showRow: (sirutaCode: string) => void } | null>(null)
  // A value field holds text it has not committed yet (it commits on blur): the series counts as changed.
  const [typing, setTyping] = useState(false)
  const typingRef = useRef(false)
  const markTyping = (on: boolean) => {
    typingRef.current = on
    setTyping(on)
  }

  // Decision 6, decided once when the page opens: a saved series with values opens on its values; a new series on
  // every row, where the next value is typed. The filled rows are frozen, so a row does not move from under the cursor.
  const [filledKeys, setFilledKeys] = useState(() => filledCodes(draft.rows))
  const [filledDefault] = useState(() => !isNew && filledKeys.size > 0)
  const refreshFilled = useCallback(() => setFilledKeys(filledCodes(getDatasetEditorDraft(resourceKey).rows)), [resourceKey])
  const filters: GridFilters = useMemo(
    () => ({ query: search.vq ?? '', county: search.county ?? '', filledOnly: search.filled === undefined ? filledDefault : search.filled === 1 }),
    [search.vq, search.county, search.filled, filledDefault],
  )
  const filledParam = (on: boolean): 0 | 1 | undefined => (on === filledDefault ? undefined : on ? 1 : 0)
  const rows = useVisibleRows({ rows: draft.rows, filters, filledKeys })
  const view = search.valuesView === 'map' ? 'map' : 'table'
  const filledCount = useMemo(() => stripEmptyDraftRows(draft.rows).length, [draft.rows])
  const invalidCodes = useMemo(() => draft.rows.filter((row) => isInvalidValue(getAdvancedMapDatasetRowNumberText(row))).map((row) => row.sirutaCode), [draft.rows])
  const counties = useMemo(() => [...new Set(directory.rows.map((row) => row.countyName))].sort((first, second) => first.localeCompare(second, 'ro')), [directory.rows])
  const title = draft.title.trim()
  const displayTitle = title || t`Untitled series`

  // ---- edits: each one an undo step, and a failed save's mark goes with it

  const edit = useCallback(
    (updater: (current: AdvancedMapDatasetDraft) => AdvancedMapDatasetDraft): number | null => {
      setFailed(false)
      return commitDraftChange(updater)
    },
    [commitDraftChange],
  )
  const onCommit = useCallback((sirutaCode: string, text: string) => edit((current) => updateRows(current, (row) => (row.sirutaCode === sirutaCode ? withValue(row, text) : row))), [edit])
  const applyNote = (sirutaCode: string, note: AdvancedMapDatasetJsonItem | null) => edit((current) => updateRows(current, (row) => (row.sirutaCode === sirutaCode ? withNote(row, note) : row)))
  const undo = () => {
    history.undo()
    refreshFilled()
  }
  const redo = () => {
    history.redo()
    refreshFilled()
  }

  // „Detalii” applies as it is typed: one undo step per field edited (the first change in a field records it).
  const detailsStep = useRef(false)
  const changeDetails = (patch: Partial<SeriesMetadata>) => {
    setFailed(false)
    if (detailsStep.current) replaceDraft({ ...withMetadata(readDraft(), patch), updatedAt: new Date().toISOString() })
    else {
      detailsStep.current = true
      commitDraftChange((current) => withMetadata(current, patch))
    }
  }

  // An import or restore notice and the step it can undo. It goes once a later step is taken (its Undo would be spent), and
  // with the page (it must not act on this draft opened again later).
  const undoNotice = useRef<{ readonly id: string | number; readonly step: number } | null>(null)
  useEffect(() => {
    const restore = pendingRestore.current
    if (restore && (typing || history.revision() !== restore.revision)) pendingRestore.current = null
    const notice = undoNotice.current
    if (notice !== null && history.revision() !== notice.step) {
      toast.dismiss(notice.id)
      undoNotice.current = null
    }
  })
  useEffect(
    () => () => {
      if (undoNotice.current !== null) toast.dismiss(undoNotice.current.id)
    },
    [],
  )

  const notifyChange = (message: string, step: number | null) => {
    if (undoNotice.current !== null) toast.dismiss(undoNotice.current.id)
    undoNotice.current = null
    if (step === null) {
      toast(message)
      return
    }
    const id = toast(message, {
      action: {
        label: t`Undo`,
        onClick: () => {
          if (latest.current && history.revision() === step) undo()
        },
      },
    })
    undoNotice.current = { id, step }
  }

  const importLines = ({ lines, overwrite }: { lines: readonly ImportLine[]; overwrite: boolean }) => {
    const byCode = new Map(lines.flatMap((line) => (line.sirutaCode === null ? [] : [[line.sirutaCode, line] as const])))
    let count = 0
    const step = edit((current) =>
      updateRows(current, (row) => {
        const line = byCode.get(row.sirutaCode)
        if (!line || (!overwrite && stripEmptyDraftRows([row]).length > 0)) return row
        const valued = line.display === '' ? row : withValue(row, line.display)
        const next = line.note ? withNote(valued, line.note) : valued
        if (next !== row) count += 1
        return next
      }),
    )
    refreshFilled()
    const imported = plural(count, { one: 'Imported # value.', other: 'Imported # values.' })
    notifyChange(imported, count === 0 ? null : step)
  }

  /** Puts a row on the screen (the filters that hide it go) and the cursor in its field. */
  const showRow = (sirutaCode: string) => {
    const filled = filledCodes(readDraft().rows)
    setFilledKeys(filled)
    const hidden = !rows.some((row) => row.sirutaCode === sirutaCode)
    if (view === 'map' || hidden) {
      onSearch({
        valuesView: undefined,
        ...(hidden ? { vq: undefined, county: undefined } : {}),
        ...(hidden && filters.filledOnly && !filled.has(sirutaCode) ? { filled: filledParam(false) } : {}),
      })
    }
    setJumpTo(sirutaCode)
  }
  const onJumped = useCallback(() => setJumpTo(null), [])
  // The address moves after the render that asked: the grid gets the jump once the row is on its list.
  const gridJump = jumpTo !== null && rows.some((row) => row.sirutaCode === jumpTo) ? jumpTo : null

  const setFilters = (next: Partial<GridFilters>) => {
    if (next.filledOnly) setFilledKeys(filledCodes(draft.rows))
    onSearch({
      ...(next.query === undefined ? {} : { vq: next.query || undefined }),
      ...(next.county === undefined ? {} : { county: next.county || undefined }),
      ...(next.filledOnly === undefined ? {} : { filled: filledParam(next.filledOnly) }),
    })
  }
  const openDetails = (open: boolean) => onSearch({ details: open ? 1 : undefined })
  const openImport = (open: boolean) => onSearch({ import: open ? 1 : undefined })

  // ---- save

  const create = async (payload: AdvancedMapDatasetSavePayload) => {
    const created = await createSeries.mutateAsync({
      title: payload.title,
      description: payload.description,
      markdown: payload.markdown,
      unit: payload.unit,
      visibility: payload.visibility,
      rows: payload.rows ?? [],
    })
    const savedKey = JSON.stringify([userId, `dataset:${created.id}`])
    migrateAdvancedMapDatasetDraftStorage(resourceKey, savedKey)
    // The series is saved: versions this browser could not move are only stale history, not a failed save.
    await migrateLocalDatasetSnapshotsResourceKey(resourceKey, savedKey).catch(() => undefined)
    toast(seriesSaved(payload.title), { action: { label: t`Use in a map`, onClick: () => void startMap({ datasetId: created.id }) } })
    void navigate({
      to: '/maps/datasets/$datasetId',
      params: { datasetId: created.id },
      search: search.from === undefined ? lang : { from: search.from, ...lang },
      replace: true,
      ignoreBlocker: true,
    })
  }

  /**
   * Who sees the series is never widened before its rows are replaced, nor narrowed after: a save that makes it more
   * visible (or keeps it as it is) sends the rows first, one that makes it less visible the details first. When the
   * first step fails nothing else is sent. Rows whose SIRUTA code is not in the list of UATs are not in the draft: they
   * go back as the server has them, so a replacement keeps them.
   */
  const update = async (current: AdvancedMapDatasetDraft, payload: AdvancedMapDatasetSavePayload, server: AdvancedMapDatasetDetail, id: string) => {
    const serverDraft = mapDatasetDetailToDraft(resourceKey, server, directory.bySirutaCode)
    const rowsChanged = createComparableAdvancedMapDatasetRowsHash(current.rows) !== createComparableAdvancedMapDatasetRowsHash(serverDraft.rows)
    const detailsChanged =
      payload.title !== server.title ||
      (payload.description ?? '') !== (server.description ?? '') ||
      (payload.markdown ?? '') !== (server.markdown ?? '') ||
      (payload.unit ?? '') !== (server.unit ?? '') ||
      payload.visibility !== server.visibility
    const saveRows = async () => {
      // Merged by code: a row the draft holds (with a value, or cleared) wins; a server row is added only for a code the
      // draft does not hold at all, so no code goes twice and a clear is never undone.
      const inDraft = new Set(current.rows.map((row) => row.sirutaCode))
      const outside = server.rows
        .filter((row) => !directory.bySirutaCode.has(row.sirutaCode) && !inDraft.has(row.sirutaCode))
        .map(({ sirutaCode, valueNumber, valueJson }) => ({ sirutaCode, valueNumber, valueJson }))
      return (await replaceRows.mutateAsync({ datasetId: id, input: { rows: [...(payload.rows ?? []), ...outside] } })).updatedAt
    }
    const saveDetails = async () =>
      (
        await updateMetadata.mutateAsync({
          datasetId: id,
          input: { title: payload.title, description: payload.description, markdown: payload.markdown, unit: payload.unit, visibility: payload.visibility },
        })
      ).updatedAt
    const rows = rowsChanged ? [saveRows] : []
    const details = detailsChanged ? [saveDetails] : []
    const narrows = VISIBILITY_REACH[payload.visibility] < VISIBILITY_REACH[server.visibility]
    let savedAt: string | null = null
    try {
      for (const step of narrows ? [...details, ...rows] : [...rows, ...details]) savedAt = await step()
    } catch (error) {
      // One step saved and the next not: the draft stays newer than the server's stamp (its clock, not this browser's),
      // so a reload keeps what is still unsaved.
      if (savedAt !== null) replaceDraft({ ...readDraft(), updatedAt: laterThan(savedAt) })
      throw error
    }
    snapshots.setBaselineFromHash(createComparableAdvancedMapDatasetDraftHash(current))
    toast(t`Saved.`)
  }

  const refuse = (current: AdvancedMapDatasetDraft, issues: readonly string[], invalid: readonly string[]) => {
    if (current.title.trim() === '') {
      setTitleError(true)
      openDetails(true)
      return
    }
    const first = invalid[0]
    if (first !== undefined) {
      const count = invalid.length
      const values = plural(count, { one: '# value is not a number', other: '# values are not numbers' })
      toast.error(t`Can’t save: ${values}.`, { action: { label: t`Show me`, onClick: () => latest.current?.showRow(first) } })
      showRow(first)
      return
    }
    // The rest (no value at all, a note's link): the validator's own sentence.
    if (issues[0] !== undefined) toast.error(issues[0])
  }

  const failSave = (error: unknown, current: AdvancedMapDatasetDraft) => {
    if (saved && datasetId !== undefined && isDatasetInUseError(error) && current.visibility === 'private' && saved.visibility !== 'private') {
      // A public map uses the series: it stays as it was (no undo step), and „Privată” shows why it is not offered.
      // Stamped after the draft (which may already be stamped after rows saved before the refusal).
      const kept = readDraft()
      replaceDraft({ ...withMetadata(kept, { visibility: saved.visibility }), updatedAt: laterThan(kept.updatedAt ?? '') })
      markPrivateRefused(datasetId)
      toast.error(t`It can't be private: a public map uses it.`)
      return
    }
    setFailed(true)
    if (isAuthRequired(error)) toast.error(t`Sign in again to save. Your changes are still here.`)
    else toast.error(t`Not saved. Your changes are still here; try again.`, { action: { label: t`Try again`, onClick: () => void latest.current?.save() } })
  }

  const save = async (): Promise<boolean> => {
    // Taken before the first await: a second Ctrl+S or click while this one runs does nothing.
    if (!latest.current || savingRef.current || pendingRestore.current) return false
    savingRef.current = true
    await commitFocusedField()
    if (!latest.current) return false
    // What was typed is in the draft now (or its row is gone without a blur): the draft alone says what changed.
    markTyping(false)
    const current = readDraft()
    const checked = validateAdvancedMapDatasetDraftForSave(current)
    if (!checked.ok) {
      savingRef.current = false
      refuse(current, checked.issues, checked.invalidSirutaCodes)
      return false
    }
    setSaving(true)
    setFailed(false)
    let leavesPage = false
    try {
      if (isNew) {
        await create(checked.payload)
        leavesPage = true
      } else if (saved && datasetId !== undefined) await update(current, checked.payload, saved, datasetId)
      return true
    } catch (error) {
      failSave(error, current)
      return false
    } finally {
      // A new series leaves for its address: it stays „Se salvează…” (and its values inert) until then.
      if (!leavesPage) {
        savingRef.current = false
        setSaving(false)
      }
    }
  }

  // Toast actions run later: they call the latest render's functions.
  useLayoutEffect(() => {
    latest.current = { save, showRow }
    return () => {
      latest.current = null
    }
  })

  // ---- leave: a saved series with changes asks; a new one never does (its draft is kept, and listed, in this browser)

  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      // A filter or a view changes the address only: never asked, and the field being typed in keeps its cursor.
      if (next.pathname === current.pathname) return false
      const focused = document.activeElement
      await commitFocusedField()
      if (isNew) {
        const kept = readDraft()
        if (holdsSomething(kept)) toast(draftKept(kept.title.trim() || t`Untitled series`))
        return false
      }
      const blocks = snapshots.isDirtyNow()
      // The dialog gives the focus back to what had it as it opened: the field (or the control) the author was on.
      if (blocks && focused instanceof HTMLElement) focused.focus()
      return blocks
    },
    // A new series keeps its draft in this browser, but not the text still in a value field.
    enableBeforeUnload: () => typingRef.current || (!isNew && snapshots.isDirtyNow()),
    withResolver: true,
  })
  const leaving = !isNew && blocker.status === 'blocked'
  const changes = useMemo(() => (leaving && saved ? countChanges(mapDatasetDetailToDraft(resourceKey, saved, directory.bySirutaCode), draft) : 0), [leaving, saved, resourceKey, directory, draft])

  // „Pleacă fără să salvezi”: once the page is gone, its unsaved edits go, and its local versions stay in „Versiuni în
  // acest browser” but are never resumed on their own (owner, 10 Dec: the map editor's rule), so the next visit shows
  // the saved series.
  const forgetOnLeave = useRef(false)
  useEffect(() => {
    const forget = forgetOnLeave
    return () => {
      if (!forget.current) return
      forgetAdvancedMapDatasetDraft(resourceKey)
      setResumeBarrier(resourceKey)
    }
  }, [resourceKey])

  // ---- delete: to the list at once, the DELETE held while its notice shows (decision 2)

  /** Held and left in one go: the move to the list must not send it, and nothing may run between the two. */
  const deleteNow = async () => {
    const toList = () => void navigate({ to: '/maps/datasets', search: lang, ignoreBlocker: true })
    if (isNew) {
      holdDraftDiscard({ userId, draftId: resource.slice('draft:'.length), title: displayTitle })
      toList()
    } else if (saved) await holdSeriesDelete({ queryClient, userId, series: saved, onHeld: toList })
  }
  /** Asked first when the series holds values, saved or typed; the undo notice follows either way. */
  const deleteCount = Math.max(filledCount, saved?.rowCount ?? 0)
  const requestDelete = async () => {
    await commitFocusedField()
    if (stripEmptyDraftRows(readDraft().rows).length > 0 || (saved?.rowCount ?? 0) > 0) setConfirmDelete(true)
    else void deleteNow()
  }

  // ---- the menu's other actions

  const copy = async () => {
    await commitFocusedField()
    const { token } = createDatasetCloneHandoff(copyOf(readDraft()))
    void navigate({ to: '/maps/datasets/new', search: { ...lang, draftId: crypto.randomUUID(), cloneRef: token } })
  }
  const exportCsv = () => {
    const current = readDraft()
    download(getAdvancedMapDatasetExportFileName(current.title, 'csv'), serializeAdvancedMapDatasetRowsToCsv(stripEmptyDraftRows(current.rows)), 'text/csv;charset=utf-8')
  }
  const exportJson = () => {
    const current = readDraft()
    download(getAdvancedMapDatasetExportFileName(current.title, 'json'), serializeAdvancedMapDatasetToJson(current), 'application/json;charset=utf-8')
  }
  const copyShown = async () => {
    const count = rows.length
    try {
      await navigator.clipboard.writeText(serializeAdvancedMapDatasetRowsToClipboardTsv(rows))
      const copied = plural(count, { one: '# row', other: '# rows' })
      toast(t`Copied ${copied} (the ones shown now), as a table.`)
    } catch {
      toast.error(t`Failed to copy data`)
    }
  }
  const restoreVersion = async (id: number) => {
    if (savingRef.current) return
    const turn = { revision: history.revision() }
    pendingRestore.current = turn
    const version = await snapshots.restoreSnapshot(id)
    if (!latest.current || pendingRestore.current !== turn) return
    pendingRestore.current = null
    if (!version || typingRef.current || history.revision() !== turn.revision) return
    const step = edit(() => ({ ...version.draft, resourceKey }))
    refreshFilled()
    notifyChange(t`Back to the chosen version.`, step)
  }

  useSeriesShortcuts({ onSave: () => void save(), onUndo: undo, onRedo: redo })

  const saveState: SaveState | null = saving
    ? 'saving'
    : failed
      ? 'failed'
      : isNew
        ? holdsSomething(draft)
          ? 'draft'
          : 'draft-empty'
        : snapshots.isDirty || typing
          ? 'dirty'
          : null
  const noteRow = noteFor === null ? null : (draft.rowsBySirutaCode[noteFor] ?? null)
  const metadata: SeriesMetadata = { title: draft.title, unit: draft.unit, description: draft.description, markdown: draft.markdown, visibility: draft.visibility }
  const publicId = saved && saved.visibility !== 'private' ? saved.publicId : null

  return (
    <div className="min-h-dvh pb-10">
      <SeriesBar
        back={back}
        title={title}
        isNew={isNew}
        visibility={draft.visibility}
        saveState={saveState}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onUndo={undo}
        onRedo={redo}
        onImport={() => openImport(true)}
        onDetails={() => openDetails(true)}
        onSave={() => void save()}
        menu={{
          filledCount,
          shownCount: rows.length,
          onExportCsv: exportCsv,
          onExportJson: exportJson,
          onCopyShown: () => void copyShown(),
          onHistory: () => setHistoryOpen(true),
          onDelete: () => void requestDelete(),
          saved: saved ? { onUseInMap: () => void startMap({ datasetId: saved.id }), onCopy: () => void copy(), publicId } : null,
        }}
      />

      {/* While a save runs the values are inert; typing in a value field counts as a change until the field is left. */}
      <div
        inert={saving}
        onInput={(event) => {
          if (event.target instanceof HTMLElement && event.target.dataset.valueSiruta !== undefined) markTyping(true)
        }}
        onKeyDown={(event) => {
          // Esc drops what the field holds: nothing typed is left.
          if (event.key === 'Escape' && event.target instanceof HTMLElement && event.target.dataset.valueSiruta !== undefined) markTyping(false)
        }}
        onBlur={() => markTyping(false)}
      >
        <SeriesValuesBar
          view={view}
          filters={filters}
          counties={counties}
          filledCount={filledCount}
          invalidCount={invalidCodes.length}
          onView={(next) => onSearch({ valuesView: next === 'map' ? 'map' : undefined })}
          onFilters={setFilters}
          onJumpToInvalid={() => {
            const first = invalidCodes[0]
            if (first !== undefined) showRow(first)
          }}
        />

        {cloneExpired && !holdsSomething(draft) ? (
          <p role="status" className="border-b px-3 py-2 text-sm text-muted-foreground md:px-4">
            {t`The copy link has expired or is not valid: you started an empty series.`}
          </p>
        ) : null}
        {view === 'table' && filledCount === 0 && !filters.filledOnly ? (
          <p className="border-b px-3 py-2 text-sm text-muted-foreground md:px-4">
            {t`Write the values in the “Value” column or`}{' '}
            <button
              type="button"
              onClick={() => openImport(true)}
              className="rounded-sm text-foreground underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {t`import them from a table`}
            </button>
            .
          </p>
        ) : null}

        {view === 'table' ? (
          <SeriesValuesGrid
            rows={rows}
            totalCount={draft.rows.length}
            unit={draft.unit}
            filters={filters}
            jumpTo={gridJump}
            onJumped={onJumped}
            onCommit={onCommit}
            onNote={setNoteFor}
            onSearchAll={() => setFilters({ filledOnly: false })}
          />
        ) : (
          <Suspense fallback={<DotLoader label={t`Loading the map`} className="py-24" />}>
            <DatasetEditorMapPreview
              resourceKey={resourceKey}
              title={draft.title}
              unit={draft.unit}
              rows={draft.rows}
              mapZoomOverride={viewport.mapZoomOverride}
              mapCenterOverride={viewport.mapCenterOverride}
              onMapViewportChange={viewport.onMapViewportChange}
              onSelectSirutaCode={showRow}
            />
          </Suspense>
        )}
      </div>

      <SeriesDetailsSheet
        open={search.details === 1}
        metadata={metadata}
        saved={saved ? { createdAt: saved.createdAt, publicId: saved.publicId } : null}
        datasetId={datasetId ?? null}
        titleError={titleError && title === '' ? t`Write a title: it is how you find the series in lists and maps.` : null}
        onOpenChange={openDetails}
        onChange={changeDetails}
        onEditStart={() => {
          detailsStep.current = false
        }}
        onEditEnd={() => {
          detailsStep.current = false
        }}
      />
      <SeriesNoteDialog row={noteRow} onApply={applyNote} onClose={() => setNoteFor(null)} />
      <SeriesImportDialog open={search.import === 1} directory={directory.rows} filledCount={filledCount} onImport={importLines} onClose={() => openImport(false)} />
      <SeriesHistoryDialog
        open={historyOpen}
        snapshots={snapshots.snapshots}
        onClose={() => setHistoryOpen(false)}
        onKeep={() => void snapshots.createManualSnapshot({ description: null })}
        onRestore={(id) => void restoreVersion(id)}
      />
      <SeriesLeaveDialog
        open={leaving}
        title={displayTitle}
        changes={changes}
        onStay={() => blocker.reset?.()}
        onDiscard={() => {
          forgetOnLeave.current = true
          blocker.proceed?.()
        }}
        onSaveAndLeave={() => {
          const { proceed, reset } = blocker
          void save().then((ok) => (ok ? proceed?.() : reset?.()))
        }}
      />
      <SeriesDeleteConfirm
        open={confirmDelete}
        isNew={isNew}
        title={displayTitle}
        count={deleteCount}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false)
          void deleteNow()
        }}
      />
    </div>
  )
}

function SeriesDeleteConfirm({
  open,
  isNew,
  title,
  count,
  onCancel,
  onConfirm,
}: Readonly<{ open: boolean; isNew: boolean; title: string; count: number; onCancel: () => void; onConfirm: () => void }>) {
  const values = plural(count, { one: '# value', other: '# values' })
  return (
    <ConfirmDeleteDialog
      open={open}
      question={isNew ? t`Discard the draft?` : t`Delete the data series?`}
      detail={isNew ? t`“${title}” has ${values}, kept only in this browser.` : t`“${title}” has ${values}.`}
      action={isNew ? t`Discard the draft` : t`Delete`}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
