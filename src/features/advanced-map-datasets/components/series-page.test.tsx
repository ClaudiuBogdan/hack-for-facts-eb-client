import { useCallback, useState, type ReactNode } from 'react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import userEvent from '@testing-library/user-event'
import { i18n } from '@lingui/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas'
import type { AdvancedMapDatasetUatDirectory } from '@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory'
import { forgetAdvancedMapDatasetDraft, getAdvancedMapDatasetDraftStorageKey, getDatasetEditorDraft } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store'
import type { AdvancedMapDatasetReferenceRow } from '@/features/advanced-map-datasets/types'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { flushHeldDeletes } from '@/features/maps-hub/held-delete/held-delete'
import { mapsLangSearch, type SeriesPageSearch } from '@/features/maps-hub/navigation/maps-search'
import { getLatestLocalDatasetSnapshot, getLocalDatasetSnapshot, listLocalDatasetSnapshots, type LocalDatasetSnapshotRecord } from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db'
import { SeriesPage } from './series-page'

type BlockerOpts = {
  shouldBlockFn: (args: { current: { pathname: string }; next: { pathname: string } }) => boolean | Promise<boolean>
  enableBeforeUnload?: boolean | (() => boolean)
}
const router = vi.hoisted(() => ({
  searchChanged: vi.fn(),
  navigate: vi.fn(async () => undefined),
  opts: null as BlockerOpts | null,
  state: { status: 'idle' } as { status: 'idle' | 'blocked'; proceed?: () => void; reset?: () => void },
}))
vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useNavigate: () => router.navigate,
  useBlocker: (opts: BlockerOpts) => {
    router.opts = opts
    return router.state
  },
  useRouter: () => ({ subscribe: () => () => undefined }),
  useCanGoBack: () => false,
  Link: ({ children, to, params, className, 'aria-label': label }: Readonly<{ children: ReactNode; to: string; params?: Record<string, string>; className?: string; 'aria-label'?: string }>) => (
    <a href={Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to)} className={className} aria-label={label}>
      {children}
    </a>
  ),
}))

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: true, user: { id: 'u1' } as { id: string } | null }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAuth: () => auth,
  useOptionalUser: () => auth.user,
  AuthSignInButton: ({ children }: Readonly<{ children: ReactNode }>) => <>{children}</>,
}))

const data = vi.hoisted(() => ({
  detail: undefined as AdvancedMapDatasetDetail | undefined,
  detailError: null as (Error & { status?: number }) | null,
  create: vi.fn(),
  replaceRows: vi.fn(),
  updateMetadata: vi.fn(),
  prepareDelete: vi.fn(),
  mapTitle: null as string | null,
}))
vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-datasets', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdvancedMapDatasetOwnerDetailQuery: (datasetId: string, enabled: boolean) => ({
    data: enabled && data.detail?.id === datasetId ? data.detail : undefined,
    isFetching: false,
    isLoading: false,
    error: enabled ? data.detailError : null,
    refetch: vi.fn(),
  }),
  useCreateAdvancedMapDatasetMutation: () => ({ mutateAsync: data.create, isPending: false }),
  useReplaceAdvancedMapDatasetRowsMutation: () => ({ mutateAsync: data.replaceRows, isPending: false }),
  useUpdateAdvancedMapDatasetMetadataMutation: () => ({ mutateAsync: data.updateMetadata, isPending: false }),
}))
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  prepareAdvancedMapDatasetDelete: data.prepareDelete,
}))
vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdvancedMapAnalyticsMapQuery: (mapId: string, enabled: boolean) => ({ data: enabled && data.mapTitle !== null ? { id: mapId, title: data.mapTitle } : undefined }),
}))

const UATS: AdvancedMapDatasetReferenceRow[] = [
  { uatId: 'a', cui: '1', sirutaCode: '100004', name: 'Victoria', levelName: 'Comuna', countyName: 'Iași' },
  { uatId: 'b', cui: '2', sirutaCode: '100005', name: 'Vicovu de Sus', levelName: 'Oras', countyName: 'Suceava' },
  { uatId: 'c', cui: '3', sirutaCode: '100006', name: 'Zau', levelName: 'Comuna', countyName: 'Mureș' },
]
const DIRECTORY: AdvancedMapDatasetUatDirectory = { rows: UATS, bySirutaCode: new Map(UATS.map((uat) => [uat.sirutaCode, uat])) }
vi.mock('@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAdvancedMapDatasetUatDirectoryQuery: () => ({ data: DIRECTORY, error: null, refetch: vi.fn() }),
}))

const versions = vi.hoisted(() => ({
  clear: vi.fn(async (_resourceKey: string) => undefined),
  migrate: vi.fn(async (_from: string, _to: string) => undefined),
}))
vi.mock('@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db', () => ({
  listLocalDatasetSnapshots: vi.fn(async () => []),
  getLatestLocalDatasetSnapshot: vi.fn(async () => null),
  getLocalDatasetSnapshot: vi.fn(async () => undefined),
  createLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  updateLocalDatasetSnapshot: vi.fn(async () => ({ id: 1 })),
  deleteLocalDatasetSnapshot: vi.fn(async () => undefined),
  clearLocalDatasetSnapshots: versions.clear,
  migrateLocalDatasetSnapshotsResourceKey: versions.migrate,
}))

vi.mock('./dataset-editor-map-preview', () => ({ DatasetEditorMapPreview: () => <p>the map preview</p> }))

type ToastOptions = { readonly action?: { readonly label: string; readonly onClick: () => void } }
const sonner = vi.hoisted(() => {
  let next = 0
  const toast = Object.assign(
    vi.fn((_message: string, _options?: ToastOptions) => (next += 1)),
    { error: vi.fn((_message: string, _options?: ToastOptions) => (next += 1)), warning: vi.fn(), success: vi.fn(), dismiss: vi.fn() },
  )
  return { toast }
})
vi.mock('sonner', () => ({ toast: sonner.toast }))

let ids = 0
/** A fresh id per test: draft stores, held deletes and private locks live at module level. */
const freshId = (name: string) => `${name}-${(ids += 1)}`

function savedSeries(id: string, overrides: Partial<AdvancedMapDatasetDetail> = {}): AdvancedMapDatasetDetail {
  return {
    id,
    userId: 'u1',
    publicId: null,
    title: 'Șomaj',
    description: null,
    markdown: null,
    markdownText: null,
    unit: '%',
    visibility: 'private',
    rowCount: 1,
    referenceCount: 0,
    replacedAt: null,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    rows: [{ sirutaCode: '100005', valueNumber: '3.5', valueJson: null }],
    ...overrides,
  }
}

const seriesKey = (id: string) => JSON.stringify(['u1', `dataset:${id}`])
const draftKey = (draftId: string) => getAdvancedMapDatasetDraftStorageKey(JSON.stringify(['u1', `draft:${draftId}`]))

/** A new series kept in this browser from an earlier visit. */
function storeDraft(draftId: string, title: string, values: Readonly<Record<string, string>>) {
  const rows = Object.entries(values).map(([sirutaCode, valueNumber]) => ({ ...UATS.find((uat) => uat.sirutaCode === sirutaCode), valueNumber, valueJson: null }))
  localStorage.setItem(draftKey(draftId), JSON.stringify({ state: { title, rows, updatedAt: '2026-12-08T10:00:00Z' }, version: 2 }))
}

const VIEWPORT = {}

function Harness({ mode, resource, datasetId, initial }: Readonly<{ mode: 'new' | 'edit'; resource: string; datasetId?: string; initial: SeriesPageSearch }>) {
  const [search, setSearch] = useState<SeriesPageSearch>(initial)
  const onSearch = useCallback((patch: Partial<SeriesPageSearch>) => {
    router.searchChanged(patch)
    setSearch((current) => ({ ...current, ...patch }))
  }, [])
  return <SeriesPage mode={mode} resource={resource} datasetId={datasetId} search={search} onSearch={onSearch} viewport={VIEWPORT} />
}

/** A saved series, its page ready (its values drawn). */
async function openSaved(detail: AdvancedMapDatasetDetail, initial: SeriesPageSearch = {}) {
  data.detail = detail
  const element = () => <Harness mode="edit" resource={`dataset:${detail.id}`} datasetId={detail.id} initial={initial} />
  const view = render(element())
  // `hidden`: an open sheet (`details: 1`) hides the page from the accessibility tree.
  await screen.findByRole('list', { name: 'Values by UAT', hidden: true })
  return { ...view, redraw: () => view.rerender(element()) }
}

/** A new series (`draftId`), its page ready. */
async function openNew(draftId: string, initial: SeriesPageSearch = {}) {
  const element = () => <Harness mode="new" resource={`draft:${draftId}`} initial={{ draftId, ...initial }} />
  const view = render(element())
  await screen.findByRole('list', { name: 'Values by UAT' })
  return { ...view, redraw: () => view.rerender(element()) }
}

const input = (place: string) => screen.getByRole('textbox', { name: `Value for ${place}` })
const queryInput = (place: string) => screen.queryByRole('textbox', { name: `Value for ${place}` })

/** Radix opens a menu on Enter; its items select on click. */
async function chooseFromMenu(item: string) {
  fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), { key: 'Enter' })
  const menuItem = await screen.findByRole('menuitem', { name: item })
  await act(async () => {
    fireEvent.click(menuItem)
  })
}

/** A promise the test settles. */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

const armed = () => {
  const { enableBeforeUnload } = router.opts as BlockerOpts
  return typeof enableBeforeUnload === 'function' ? enableBeforeUnload() : enableBeforeUnload
}

const leaving = (from: string, to: string) => ({ current: { pathname: from }, next: { pathname: to } })
const lang = () => mapsLangSearch(i18n.locale)
const toastTexts = () => [...sonner.toast.mock.calls, ...sonner.toast.error.mock.calls].map((call) => call[0])

beforeEach(() => {
  auth.isLoaded = true
  auth.isSignedIn = true
  auth.user = { id: 'u1' }
  data.detail = undefined
  data.detailError = null
  data.mapTitle = null
  router.opts = null
  router.state = { status: 'idle' }
  for (const mock of [data.create, data.replaceRows, data.updateMetadata, data.prepareDelete]) mock.mockReset()
})

afterEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

describe('SeriesPage — saving', () => {
  it('Ctrl+S saves the value still being typed', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.replaceRows.mockResolvedValue(savedSeries(id))
    await openSaved(savedSeries(id), { filled: 0 })
    // A short page still puts the site footer below the fold.
    expect(screen.getByRole('heading', { level: 1 }).closest('.pb-10')).toHaveClass('min-h-dvh')
    await user.type(input('Victoria, Iași'), '12,5')
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() =>
      expect(data.replaceRows).toHaveBeenCalledWith(
        expect.objectContaining({ datasetId: id, input: { rows: expect.arrayContaining([{ sirutaCode: '100004', valueNumber: '12.5', valueJson: null }]) } }),
      ),
    )
    expect(data.updateMetadata).not.toHaveBeenCalled()
    await waitFor(() => expect(sonner.toast).toHaveBeenCalledWith('Saved.'))
  })

  it('saving a new series replaces the address with /$id, keeping from and lang, and says it is saved', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj 2024', { '100004': '7' })
    data.create.mockResolvedValue(savedSeries('d-new', { title: 'Șomaj 2024' }))
    await openNew(draftId, { from: 'm1' })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.navigate).toHaveBeenCalledWith({
        to: '/maps/datasets/$datasetId',
        params: { datasetId: 'd-new' },
        search: { from: 'm1', ...lang() },
        replace: true,
        ignoreBlocker: true,
      }),
    )
    expect(data.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Șomaj 2024', rows: [{ sirutaCode: '100004', valueNumber: '7', valueJson: null }] }))
    const saved = sonner.toast.mock.calls.find((call) => call[0] === 'The series “Șomaj 2024” is saved.')
    expect(saved?.[1]?.action?.label).toBe('Use in a map')
    // The draft moved to the saved series' key: the hub no longer lists it.
    expect(localStorage.getItem(draftKey(draftId))).toBeNull()
  })

  it('save refusals are sentences, never the API message', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.replaceRows.mockRejectedValue(new Error('Failed to fetch'))
    await openSaved(savedSeries(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Not saved. Your changes are still here; try again.', expect.anything()))
    expect(sonner.toast.error.mock.lastCall?.[1]?.action?.label).toBe('Try again')
    expect(toastTexts().join(' ')).not.toContain('Failed to fetch')
    // The change is still there, and still unsaved.
    expect(input('Victoria, Iași')).toHaveValue('8')
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it.each(['before retry', 'during field commit'])('does not retry after the series editor leaves %s', async (when) => {
    const user = userEvent.setup()
    data.replaceRows.mockRejectedValue(new Error('offline'))
    const view = await openSaved(savedSeries(freshId('d')), { filled: 0 })
    await user.type(input('Victoria, Iași'), '8')
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalled())
    const retry = sonner.toast.error.mock.lastCall?.[1]?.action
    expect(retry?.label).toBe('Try again')
    data.replaceRows.mockClear()
    if (when === 'before retry') view.unmount()
    retry?.onClick()
    if (when === 'during field commit') view.unmount()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(data.replaceRows).not.toHaveBeenCalled()
  })

  it('restores directory rows from storage after the only value was cleared', async () => {
    const user = userEvent.setup()
    const detail = savedSeries(freshId('d'), { updatedAt: '2020-01-01T00:00:00Z' })
    const key = seriesKey(detail.id)
    const storageKey = getAdvancedMapDatasetDraftStorageKey(key)
    const view = await openSaved(detail)
    await user.clear(input('Vicovu de Sus, Suceava'))
    await user.tab()
    view.unmount()
    const stored = sessionStorage.getItem(storageKey)!
    expect(JSON.parse(stored).state.rows).toEqual([])
    forgetAdvancedMapDatasetDraft(key)
    sessionStorage.setItem(storageKey, stored)

    await openSaved(detail)
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('')
    expect(input('Victoria, Iași')).toHaveValue('')
    expect(input('Zau, Mureș')).toHaveValue('')
    expect(armed()).toBe(true)
  })

  it('a value still being typed in a saved series is a change: Save shows and leaving the tab warns', async () => {
    const user = userEvent.setup()
    await openSaved(savedSeries(freshId('d')), { filled: 0 })
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await user.type(input('Victoria, Iași'), '4') // the cursor stays in the field
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(armed()).toBe(true)
  })

  it('Esc in a value field drops the typed text and the change with it', async () => {
    const user = userEvent.setup()
    await openSaved(savedSeries(freshId('d')), { filled: 0 })
    await user.type(input('Victoria, Iași'), '4')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(armed()).toBe(false)
  })

  it('a save clears the typing mark even when the field typed in is never left (a row gone without a blur)', async () => {
    const id = freshId('d')
    data.replaceRows.mockResolvedValue(savedSeries(id))
    await openSaved(savedSeries(id), { filled: 0 })
    // Text typed into a row that never had the focus, so no blur will come.
    fireEvent.input(input('Victoria, Iași'), { target: { value: '4' } })
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => expect(sonner.toast).toHaveBeenCalledWith('Saved.'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull())
    expect(armed()).toBe(false)
  })

  it('a new series being saved keeps its values inert until it has left', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    const answer = deferred<AdvancedMapDatasetDetail>()
    data.create.mockReturnValue(answer.promise)
    await openNew(draftId)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(input('Victoria, Iași').closest('[inert]')).not.toBeNull())
    await act(async () => answer.resolve(savedSeries('d-new', { title: 'Șomaj' })))
    await waitFor(() => expect(router.navigate).toHaveBeenCalled())
    expect(input('Victoria, Iași').closest('[inert]')).not.toBeNull()
  })

  it('two quick saves make one series', async () => {
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    data.create.mockReturnValue(new Promise(() => undefined))
    await openNew(draftId)
    // In the same task: a click and Ctrl+S before either has read the draft.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      fireEvent.keyDown(window, { key: 's', ctrlKey: true })
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(data.create).toHaveBeenCalledTimes(1)
  })

  it('a version list that could not move after the series was created is not a failed save', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    data.create.mockResolvedValue(savedSeries('d-new', { title: 'Șomaj' }))
    versions.migrate.mockRejectedValueOnce(new Error('QuotaExceededError'))
    await openNew(draftId)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/maps/datasets/$datasetId' })))
    expect(sonner.toast.error).not.toHaveBeenCalled()
  })

  it('a lapsed sign-in on save asks to sign in again, with no retry', async () => {
    const user = userEvent.setup()
    data.replaceRows.mockRejectedValue(new ApiAuthRequiredError())
    await openSaved(savedSeries(freshId('d')), { filled: 0 })
    await user.type(input('Victoria, Iași'), '8')
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Sign in again to save. Your changes are still here.'))
  })

  it('„Show me” in a toast acts on the filters as they are when it is clicked', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': 'mult' })
    await openNew(draftId)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalled())
    const showMe = sonner.toast.error.mock.lastCall?.[1]?.action
    await user.selectOptions(screen.getByRole('combobox', { name: 'County' }), 'Mureș')
    expect(queryInput('Victoria, Iași')).toBeNull()
    await act(async () => showMe?.onClick())
    expect(await screen.findByRole('textbox', { name: 'Value for Victoria, Iași' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'County' })).toHaveValue('')
  })

  it('an old Show me action cannot change the search after unmount', async () => {
    const user = userEvent.setup()
    const id = freshId('draft')
    storeDraft(id, 'Șomaj', { '100004': 'mult' })
    const view = await openNew(id)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalled())
    const show = sonner.toast.error.mock.lastCall?.[1]?.action
    expect(show?.label).toBe('Show me')
    await user.selectOptions(screen.getByRole('combobox', { name: 'County' }), 'Mureș')
    view.unmount()
    router.searchChanged.mockClear()
    show?.onClick()
    expect(router.searchChanged).not.toHaveBeenCalled()
  })

  it('an untitled series opens Details with the title marked', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, '', { '100004': '7' })
    await openNew(draftId)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Write a title: it is how you find the series in lists and maps.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveAttribute('aria-invalid', 'true')
    expect(data.create).not.toHaveBeenCalled()
  })

  it('values that are not numbers are counted, with a way to the first', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': 'mult', '100006': '1,2,3' })
    await openNew(draftId)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Can’t save: 2 values are not numbers.', expect.anything()))
    expect(sonner.toast.error.mock.lastCall?.[1]?.action?.label).toBe('Show me')
    expect(data.create).not.toHaveBeenCalled()
  })

  it('a refused switch to private puts the visibility back and says why', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.updateMetadata.mockRejectedValue({ type: 'DatasetInUseError' })
    await openSaved(savedSeries(id, { visibility: 'public', publicId: 'p1' }), { details: 1 })
    await user.click(screen.getByRole('radio', { name: /Private/ }))
    await user.click(screen.getByRole('button', { name: 'All done' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("It can't be private: a public map uses it."))
    expect(data.replaceRows).not.toHaveBeenCalled()
    expect(getDatasetEditorDraft(seriesKey(id)).visibility).toBe('public')
    // Putting it back is no undo step: undo goes to before the switch, not to „Privată” again.
    await user.click(screen.getByRole('button', { name: 'Undo the last change' }))
    expect(getDatasetEditorDraft(seriesKey(id)).visibility).toBe('public')
  })

  it('Ctrl+S in the Details title field saves (the browser keeps its own save to itself); Ctrl+Z there does not undo the series', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.updateMetadata.mockResolvedValue(savedSeries(id, { title: 'Șomaj 2024' }))
    await openSaved(savedSeries(id), { details: 1 })
    const titleField = screen.getByRole('textbox', { name: 'Title' })
    await user.type(titleField, ' 2024')
    expect(fireEvent.keyDown(titleField, { key: 'z', ctrlKey: true })).toBe(true) // not handled: the field's own undo
    expect(getDatasetEditorDraft(seriesKey(id)).title).toBe('Șomaj 2024')
    expect(fireEvent.keyDown(titleField, { key: 's', ctrlKey: true })).toBe(false) // handled: default prevented
    await waitFor(() => expect(data.updateMetadata).toHaveBeenCalledWith(expect.objectContaining({ input: expect.objectContaining({ title: 'Șomaj 2024' }) })))
  })

  it('Ctrl+Z inside a dialog leaves the series alone', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const { redraw } = await openSaved(savedSeries(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '4')
    await user.tab()
    await user.click(screen.getByRole('button', { name: 'Șomaj' })) // the title opens Details
    redraw()
    screen.getByRole('button', { name: 'All done' }).focus()
    await user.keyboard('{Control>}z{/Control}')
    expect(getDatasetEditorDraft(seriesKey(id)).rowsBySirutaCode['100004']?.valueNumber).toBe('4')
  })

  it('Astra A1: a row removed and the series made public, the rows failing: no PATCH widens who sees it', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.replaceRows.mockRejectedValue(new Error('Failed to fetch'))
    data.updateMetadata.mockResolvedValue(savedSeries(id, { visibility: 'public', publicId: 'p1' }))
    const rows = [
      { sirutaCode: '100004', valueNumber: '2', valueJson: null },
      { sirutaCode: '100005', valueNumber: '3.5', valueJson: null },
    ]
    await openSaved(savedSeries(id, { rowCount: 2, rows }), { details: 1 })
    await user.click(screen.getByRole('radio', { name: /^Public/ }))
    await user.click(screen.getByRole('button', { name: 'All done' }))
    await user.clear(input('Vicovu de Sus, Suceava'))
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Not saved. Your changes are still here; try again.', expect.anything()))
    expect(data.replaceRows).toHaveBeenCalledWith(expect.objectContaining({ input: { rows: [{ sirutaCode: '100004', valueNumber: '2', valueJson: null }] } }))
    expect(data.updateMetadata).not.toHaveBeenCalled()
  })

  it('Astra follow-up: a save that narrows who sees it sends the details first; refused, it sends no rows', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.updateMetadata.mockRejectedValue({ type: 'DatasetInUseError' })
    data.replaceRows.mockResolvedValue(savedSeries(id))
    await openSaved(savedSeries(id, { visibility: 'public', publicId: 'p1' }), { details: 1, filled: 0 })
    await user.click(screen.getByRole('radio', { name: /^Private/ }))
    await user.click(screen.getByRole('button', { name: 'All done' }))
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("It can't be private: a public map uses it."))
    expect(data.updateMetadata).toHaveBeenCalledWith(expect.objectContaining({ input: expect.objectContaining({ visibility: 'private' }) }))
    expect(data.replaceRows).not.toHaveBeenCalled()
  })

  it('Astra A2: rows saved and the details refused: a reload keeps the unsaved details over the newer server rows', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    // The server's clock runs ahead of this browser's: the stamp must come from the server's answer.
    const replaced = savedSeries(id, { updatedAt: '2099-01-01T10:00:00Z', rows: [{ sirutaCode: '100004', valueNumber: '8', valueJson: null }, { sirutaCode: '100005', valueNumber: '3.5', valueJson: null }] })
    data.replaceRows.mockResolvedValue(replaced)
    data.updateMetadata.mockRejectedValue(new Error('Failed to fetch'))
    const view = await openSaved(savedSeries(id), { details: 1, filled: 0 })
    await user.type(screen.getByRole('textbox', { name: 'Title' }), ' 2024')
    await user.click(screen.getByRole('button', { name: 'All done' }))
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Not saved. Your changes are still here; try again.', expect.anything()))
    expect(data.replaceRows).toHaveBeenCalled()
    view.unmount()

    // The reload: the server has the new rows (and a newer stamp) under the old title.
    await openSaved(replaced, { filled: 0 })
    expect(getDatasetEditorDraft(seriesKey(id)).title).toBe('Șomaj 2024')
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('Astra A3: a saved row whose SIRUTA code is not in the list of UATs is sent back with the replacement', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const outside = { sirutaCode: '999999', valueNumber: '1.25', valueJson: { type: 'text' as const, value: { text: 'vechi' } } }
    const series = savedSeries(id, { rowCount: 2, rows: [{ sirutaCode: '100005', valueNumber: '3.5', valueJson: null }, outside] })
    data.replaceRows.mockResolvedValue(series)
    await openSaved(series, { filled: 0 })
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(data.replaceRows).toHaveBeenCalled())
    const rows = (data.replaceRows.mock.lastCall?.[0] as { input: { rows: unknown[] } }).input.rows
    expect(rows).toContainEqual(outside)
    expect(rows).toContainEqual({ sirutaCode: '100004', valueNumber: '8', valueJson: null })
    expect(rows).toContainEqual({ sirutaCode: '100005', valueNumber: '3.5', valueJson: null })
  })
})

describe('SeriesPage — rows outside the list of UATs (Astra r2 4)', () => {
  /** A saved series' draft kept in this tab from before „Fost” left the list of UATs, newer than the server. */
  function resumeDraftWithFormerUat(id: string, value: string) {
    const rows = [
      { ...UATS[1], valueNumber: '3,5', valueJson: null },
      { uatId: 'x', cui: '9', sirutaCode: '999999', name: 'Fost', levelName: 'Comuna', countyName: 'Iași', valueNumber: value, valueJson: null },
    ]
    sessionStorage.setItem(
      getAdvancedMapDatasetDraftStorageKey(seriesKey(id)),
      JSON.stringify({ state: { datasetId: id, title: 'Șomaj', unit: '%', visibility: 'private', rows, updatedAt: '2099-01-01T10:00:00Z' }, version: 2 }),
    )
  }
  const sent = () => (data.replaceRows.mock.lastCall?.[0] as { input: { rows: { sirutaCode: string; valueNumber: string | null }[] } }).input.rows
  const server = (id: string) =>
    savedSeries(id, { rowCount: 2, rows: [{ sirutaCode: '100005', valueNumber: '3.5', valueJson: null }, { sirutaCode: '999999', valueNumber: '1.25', valueJson: null }] })

  it('a code the draft already holds is sent once, with the draft’s value', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    resumeDraftWithFormerUat(id, '2')
    data.replaceRows.mockResolvedValue(server(id))
    await openSaved(server(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(data.replaceRows).toHaveBeenCalled())
    expect(sent().filter((row) => row.sirutaCode === '999999')).toEqual([{ sirutaCode: '999999', valueNumber: '2', valueJson: null }])
  })

  it('a cleared row the draft holds stays cleared: the server’s value is not brought back', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    resumeDraftWithFormerUat(id, '2')
    data.replaceRows.mockResolvedValue(server(id))
    await openSaved(server(id), { filled: 0 })
    await user.clear(input('Fost, Iași'))
    await user.tab()
    await user.type(input('Victoria, Iași'), '8')
    await user.tab()
    await user.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() => expect(data.replaceRows).toHaveBeenCalled())
    expect(sent().map((row) => row.sirutaCode).sort()).toEqual(['100004', '100005'])
  })
})

describe('SeriesPage — import notice (Astra A10)', () => {
  async function importLine(user: ReturnType<typeof userEvent.setup>, line: string, { keep = false } = {}) {
    await user.click(screen.getByRole('button', { name: 'Import' }))
    await user.type(await screen.findByRole('textbox', { name: 'The lines to import' }), line)
    if (keep) await user.click(screen.getByRole('checkbox', { name: 'Replace the values you already have for the same UATs' }))
    await user.click(screen.getByRole('button', { name: /^Import \d/ }))
  }
  const importNotice = () => sonner.toast.mock.calls.find((call) => /^Imported/.test(call[0]))

  it('nothing imported: no Undo, and the edit before it stays', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    await openNew(draftId)
    await user.type(input('Vicovu de Sus, Suceava'), '3')
    await user.tab()
    await importLine(user, '100004;9', { keep: true })
    await waitFor(() => expect(importNotice()).toBeDefined())
    expect(importNotice()?.[0]).toBe('Imported 0 values.')
    expect(importNotice()?.[1]?.action).toBeUndefined()
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('3')
  })

  it('the Undo takes back the import while it is the latest step, and nothing once another edit follows', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    await openNew(draftId)
    await importLine(user, '100005;9')
    await waitFor(() => expect(importNotice()?.[0]).toBe('Imported 1 value.'))
    const undoImport = importNotice()?.[1]?.action
    expect(undoImport?.label).toBe('Undo')
    await user.type(input('Zau, Mureș'), '4')
    await user.tab()
    await act(async () => undoImport?.onClick())
    expect(input('Zau, Mureș')).toHaveValue('4')
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('9')

    // Undone with the toolbar, the import's own Undo is spent too.
    await user.click(screen.getByRole('button', { name: 'Undo the last change' }))
    expect(input('Zau, Mureș')).toHaveValue('')
    await act(async () => undoImport?.onClick())
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('9')
  })

  it('the Undo right after an import takes it back', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    await openNew(draftId)
    await importLine(user, '100005;9')
    await waitFor(() => expect(importNotice()?.[0]).toBe('Imported 1 value.'))
    await act(async () => importNotice()?.[1]?.action?.onClick())
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('')
  })
  it('post-Astra M5: the import notice goes as soon as a later step is taken, so its Undo never sits there spent', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    await openNew(draftId)
    await importLine(user, '100005;9')
    await waitFor(() => expect(importNotice()?.[0]).toBe('Imported 1 value.'))
    const id = sonner.toast.mock.results[sonner.toast.mock.calls.findIndex((call) => /^Imported/.test(call[0]))]?.value as number
    expect(sonner.toast.dismiss).not.toHaveBeenCalledWith(id)

    await user.type(input('Zau, Mureș'), '4')
    await user.tab()
    await waitFor(() => expect(sonner.toast.dismiss).toHaveBeenCalledWith(id))
  })

  it('Astra r2 10: leaving the page takes its import notice away, so its Undo cannot act on the draft reopened later', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Șomaj', { '100004': '7' })
    const view = await openNew(draftId)
    await importLine(user, '100005;9')
    await waitFor(() => expect(importNotice()?.[0]).toBe('Imported 1 value.'))
    const id = sonner.toast.mock.results[sonner.toast.mock.calls.findIndex((call) => /^Imported/.test(call[0]))]?.value as number
    expect(sonner.toast.dismiss).not.toHaveBeenCalledWith(id)
    view.unmount()
    expect(sonner.toast.dismiss).toHaveBeenCalledWith(id)
  })
})

describe('SeriesPage — leaving', () => {
  it('a saved series with changes asks with three choices, the change still being typed counted', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const { redraw } = await openSaved(savedSeries(id), { filled: 0 })
    const opts = () => router.opts as BlockerOpts
    expect(await opts().shouldBlockFn(leaving(`/maps/datasets/${id}`, '/maps/datasets'))).toBe(false)
    await user.type(input('Victoria, Iași'), '9') // the cursor stays in the field
    let blocks = false
    await act(async () => {
      blocks = await opts().shouldBlockFn(leaving(`/maps/datasets/${id}`, '/maps/datasets'))
    })
    expect(blocks).toBe(true)
    // A filter change stays on the page: never asked.
    expect(await opts().shouldBlockFn(leaving(`/maps/datasets/${id}`, `/maps/datasets/${id}`))).toBe(false)
    router.state = { status: 'blocked', proceed: vi.fn(), reset: vi.fn() }
    redraw()
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('You have 1 unsaved change to “Șomaj”.')).toBeInTheDocument()
    expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Stay', 'Leave unsaved', 'Save and leave'])
  })

  it('„Save and leave” with a field focused saves it, then leaves', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.replaceRows.mockResolvedValue(savedSeries(id))
    const { redraw } = await openSaved(savedSeries(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '7') // focus stays in the field
    const proceed = vi.fn()
    router.state = { status: 'blocked', proceed, reset: vi.fn() }
    redraw()
    await user.click(await screen.findByRole('button', { name: 'Save and leave' }))
    await waitFor(() => expect(proceed).toHaveBeenCalledTimes(1))
    expect(data.replaceRows).toHaveBeenCalledWith(expect.objectContaining({ input: { rows: expect.arrayContaining([expect.objectContaining({ sirutaCode: '100004', valueNumber: '7' })]) } }))
  })

  it('„Save and leave” on an untitled series stays and opens Detalii with the focus in the title (fix 2, F1)', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const { redraw } = await openSaved(savedSeries(id, { title: '' }), { filled: 0 })
    await user.type(input('Victoria, Iași'), '7')
    const back = screen.getByRole('link', { name: 'Back to Data series' })
    back.focus()
    const proceed = vi.fn()
    const reset = vi.fn(() => {
      router.state = { status: 'idle' }
    })
    router.state = { status: 'blocked', proceed, reset }
    redraw()
    await user.click(await screen.findByRole('button', { name: 'Save and leave' }))
    await waitFor(() => expect(reset).toHaveBeenCalled())
    redraw()

    const title = await screen.findByRole('textbox', { name: 'Title' })
    await waitFor(() => expect(title).toHaveFocus())
    expect(proceed).not.toHaveBeenCalled()
    expect(data.replaceRows).not.toHaveBeenCalled()
  })

  it('„Stay” gives the focus back to the field being typed in', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const { redraw } = await openSaved(savedSeries(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '9') // the cursor stays in the field
    await act(async () => {
      await (router.opts as BlockerOpts).shouldBlockFn(leaving(`/maps/datasets/${id}`, '/maps/datasets'))
    })
    const reset = vi.fn(() => {
      router.state = { status: 'idle' }
    })
    router.state = { status: 'blocked', proceed: vi.fn(), reset }
    redraw()
    await user.click(await screen.findByRole('button', { name: 'Stay' }))
    expect(reset).toHaveBeenCalled()
    redraw()
    await waitFor(() => expect(input('Victoria, Iași')).toHaveFocus())
  })

  /** Types 9 for Victoria in a saved series and leaves it with „Leave unsaved”; the version this browser kept of it. */
  async function leaveUnsaved(user: ReturnType<typeof userEvent.setup>, id: string, { versionAt }: { versionAt: number }) {
    const view = await openSaved(savedSeries(id), { filled: 0 })
    await user.type(input('Victoria, Iași'), '9')
    await user.tab()
    expect(sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(seriesKey(id)))).not.toBeNull()
    const at = new Date(versionAt).toISOString()
    const version: LocalDatasetSnapshotRecord = { id: 7, resourceKey: seriesKey(id), createdAt: at, updatedAt: at, source: 'auto', description: null, draft: getDatasetEditorDraft(seriesKey(id)), comparableHash: 'h7', numberFormat: 'display' }
    const proceed = vi.fn()
    router.state = { status: 'blocked', proceed, reset: vi.fn() }
    view.redraw()
    await user.click(await screen.findByRole('button', { name: 'Leave unsaved' }))
    expect(proceed).toHaveBeenCalled()
    view.unmount() // the move away
    router.state = { status: 'idle' }
    expect(sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(seriesKey(id)))).toBeNull()
    expect(versions.clear).not.toHaveBeenCalled()
    return version
  }

  async function reopenWith(version: LocalDatasetSnapshotRecord, id: string) {
    vi.mocked(getLatestLocalDatasetSnapshot).mockResolvedValue(version)
    vi.mocked(listLocalDatasetSnapshots).mockResolvedValue([version])
    return openSaved(savedSeries(id), { filled: 0 })
  }

  afterEach(() => {
    vi.mocked(getLatestLocalDatasetSnapshot).mockResolvedValue(null)
    vi.mocked(listLocalDatasetSnapshots).mockResolvedValue([])
  })

  async function startRestore(read: Promise<LocalDatasetSnapshotRecord | undefined>) {
    vi.mocked(getLocalDatasetSnapshot).mockReturnValueOnce(read)
    await chooseFromMenu('Versions in this browser')
    fireEvent.click(await screen.findByRole('button', { name: /Go back to it/ }))
    expect(getLocalDatasetSnapshot).toHaveBeenCalledWith(7)
  }

  it('blocks Ctrl+S during restore, then lets an edit cancel the read and be saved', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const version = await leaveUnsaved(user, id, { versionAt: Date.now() - 1000 })
    await reopenWith(version, id)
    await user.type(input('Victoria, Iași'), '4')
    await user.tab()
    const read = deferred<LocalDatasetSnapshotRecord>()
    await startRestore(read.promise)
    await user.keyboard('{Control>}s{/Control}')
    await user.type(input('Zau, Mureș'), '6')
    await user.tab()
    expect(data.replaceRows).not.toHaveBeenCalled()
    data.replaceRows.mockResolvedValue(savedSeries(id))
    await user.keyboard('{Control>}s{/Control}')
    await waitFor(() => expect(data.replaceRows).toHaveBeenCalledTimes(1))
    await act(async () => read.resolve(version))
    expect(input('Victoria, Iași')).toHaveValue('4')
    expect(input('Zau, Mureș')).toHaveValue('6')
  })

  it('ignores a superseded restore and a read that finishes after leaving', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const version = await leaveUnsaved(user, id, { versionAt: Date.now() - 1000 })
    const view = await reopenWith(version, id)
    const first = deferred<LocalDatasetSnapshotRecord>()
    const second = deferred<LocalDatasetSnapshotRecord>()
    await startRestore(first.promise)
    await startRestore(second.promise)
    await act(async () => first.resolve(version))
    expect(input('Victoria, Iași')).toHaveValue('')
    view.unmount()
    await act(async () => second.resolve(version))
    expect(getDatasetEditorDraft(seriesKey(id)).rowsBySirutaCode['100004'].valueNumber).toBe('')
    expect(toastTexts()).not.toContain('Back to the chosen version.')
  })

  it.each(['edit', 'unmount'])('dismisses restore Undo and ignores its callback after a later %s', async (next) => {
    const user = userEvent.setup()
    const id = freshId('d')
    const version = await leaveUnsaved(user, id, { versionAt: Date.now() - 1000 })
    const view = await reopenWith(version, id)
    await startRestore(Promise.resolve(version))
    await waitFor(() => expect(input('Victoria, Iași')).toHaveValue('9'))
    const undo = sonner.toast.mock.lastCall?.[1]?.action
    const noticeId = sonner.toast.mock.results[sonner.toast.mock.results.length - 1].value
    expect(undo?.label).toBe('Undo')
    if (next === 'edit') {
      await user.type(input('Zau, Mureș'), '6')
      await user.tab()
    } else view.unmount()
    expect(sonner.toast.dismiss).toHaveBeenCalledWith(noticeId)
    const before = getDatasetEditorDraft(seriesKey(id))
    await act(async () => undo?.onClick())
    expect(getDatasetEditorDraft(seriesKey(id))).toEqual(before)
  })

  it('Owner (series too): „Leave unsaved” forgets the edits but keeps the local versions; the next visit opens the saved series and lists them', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const version = await leaveUnsaved(user, id, { versionAt: Date.now() - 1_000 })

    await reopenWith(version, id)
    expect(input('Victoria, Iași')).toHaveValue('')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    await chooseFromMenu('Versions in this browser')
    const dialog = await screen.findByRole('dialog', { name: 'Versions in this browser' })
    expect(within(dialog).getByText(/automatic/)).toBeInTheDocument()
  })

  it('Owner (series too): a local version written after that leave does resume', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    const version = await leaveUnsaved(user, id, { versionAt: Date.now() + 60_000 })

    await reopenWith(version, id)
    expect(input('Victoria, Iași')).toHaveValue('9')
  })

  it('a new series never asks; leaving one with content says where its draft stays', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    await openNew(draftId)
    const opts = () => router.opts as BlockerOpts
    // Nothing in it: nothing said.
    expect(await opts().shouldBlockFn(leaving('/maps/datasets/new', '/maps/datasets'))).toBe(false)
    expect(sonner.toast).not.toHaveBeenCalled()
    await user.type(input('Victoria, Iași'), '5') // still being typed
    let blocks = true
    await act(async () => {
      blocks = await opts().shouldBlockFn(leaving('/maps/datasets/new', '/maps/datasets'))
    })
    expect(blocks).toBe(false)
    expect(sonner.toast).toHaveBeenCalledWith('The draft “Untitled series” stays in this browser, in Data series.')
  })

  it('beforeunload is armed only while a saved series has changes', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Ciornă', { '100004': '1' })
    const view = await openNew(draftId)
    expect(armed()).toBe(false)
    view.unmount()

    const id = freshId('d')
    await openSaved(savedSeries(id), { filled: 0 })
    expect(armed()).toBe(false)
    await user.type(input('Victoria, Iași'), '4')
    await user.tab()
    await waitFor(() => expect(armed()).toBe(true))
  })

  it('Astra A9: a new series warns on unload while a value field holds typed text, and not once it is in the draft', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Ciornă', { '100004': '1' })
    await openNew(draftId, { filled: 0 })
    expect(armed()).toBe(false)
    await user.type(input('Vicovu de Sus, Suceava'), '4') // the cursor stays in the field
    expect(armed()).toBe(true)
    await user.tab()
    expect(armed()).toBe(false)
  })

  it('back goes to the map the page came from', async () => {
    data.mapTitle = 'Harta mea'
    await openSaved(savedSeries(freshId('d')), { from: 'm1' })
    expect(screen.getByRole('link', { name: 'Back to the map “Harta mea”' })).toHaveAttribute('href', '/maps/editor/m1')
  })
})

describe('SeriesPage — what it shows', () => {
  it('a saved series opens on its values; a new one on all rows', async () => {
    const view = await openSaved(savedSeries(freshId('d')))
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('3,5')
    expect(queryInput('Victoria, Iași')).toBeNull()
    // The switch is drawn twice (phone and wide screens), both bound to one state.
    for (const filledOnly of screen.getAllByRole('switch', { name: /Only filled/ })) expect(filledOnly).toBeChecked()
    view.unmount()

    const draftId = freshId('draft')
    storeDraft(draftId, 'Ciornă', { '100005': '3' })
    await openNew(draftId)
    expect(input('Victoria, Iași')).toBeInTheDocument()
    expect(input('Vicovu de Sus, Suceava')).toHaveValue('3')
  })

  it('no „is live” banner and one save control', async () => {
    const user = userEvent.setup()
    await openSaved(savedSeries(freshId('d')), { filled: 0 })
    // Clean: the state in words, no button.
    expect(screen.queryAllByRole('button', { name: /^Save/ })).toHaveLength(0)
    await user.type(input('Victoria, Iași'), '2')
    await user.tab()
    expect(await screen.findAllByRole('button', { name: /^Save/ })).toHaveLength(1)
    expect(screen.queryByText(/is live|este publicat/i)).toBeNull()
  })

  it('a first-run hint offers the import while nothing is filled', async () => {
    const user = userEvent.setup()
    await openNew(freshId('draft'))
    await user.click(screen.getByRole('button', { name: 'import them from a table' }))
    expect(await screen.findByRole('dialog', { name: 'Import values' })).toBeInTheDocument()
  })

  it('the Map tab is lazy', () => {
    const source = readFileSync(path.join(process.cwd(), 'src/features/advanced-map-datasets/components/series-page.tsx'), 'utf8')
    expect(source).not.toMatch(/^import .*dataset-editor-map-preview/m)
    expect(source).toMatch(/lazy\(/)
  })
})

describe('SeriesPage — delete', () => {
  it('deleting a series with unsaved changes moves to the list past the blocker', async () => {
    const user = userEvent.setup()
    const id = freshId('d')
    data.prepareDelete.mockResolvedValue({ send: vi.fn(async () => undefined) })
    await openSaved(savedSeries(id, { rows: [], rowCount: 0 }), { details: 1 })
    await user.type(screen.getByRole('textbox', { name: 'Unit' }), ' total')
    await user.click(screen.getByRole('button', { name: 'All done' }))
    await chooseFromMenu('Delete the series')
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith({ to: '/maps/datasets', search: lang(), ignoreBlocker: true }))
    expect(data.prepareDelete).toHaveBeenCalledWith(id)
    expect(sonner.toast).toHaveBeenCalledWith('The series “Șomaj” was deleted.', expect.anything())
    // Sent: what this browser kept of the series goes too.
    expect(sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(seriesKey(id)))).not.toBeNull()
    await act(async () => {
      flushHeldDeletes()
    })
    await waitFor(() => expect(sessionStorage.getItem(getAdvancedMapDatasetDraftStorageKey(seriesKey(id)))).toBeNull())
    expect(versions.clear).toHaveBeenCalledWith(seriesKey(id))
  })

  it('deleting asks when the saved series holds values, even with none in the draft', async () => {
    data.prepareDelete.mockResolvedValue({ send: vi.fn(async () => undefined) })
    await openSaved(savedSeries(freshId('d'), { rows: [], rowCount: 3 }))
    await chooseFromMenu('Delete the series')
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('“Șomaj” has 3 values.')).toBeInTheDocument()
    expect(data.prepareDelete).not.toHaveBeenCalled()
  })

  it('a refused delete is said by kind: a map uses the series', async () => {
    const id = freshId('d')
    const send = vi.fn(async () => Promise.reject({ type: 'DatasetInUseError', details: { referencingMaps: [{ mapId: 'm1' }] } }))
    data.prepareDelete.mockResolvedValue({ send })
    await openSaved(savedSeries(id, { rows: [], rowCount: 0 }))
    await chooseFromMenu('Delete the series')
    await waitFor(() => expect(router.navigate).toHaveBeenCalled())
    await act(async () => {
      flushHeldDeletes()
    })
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('“Șomaj” wasn\'t deleted: a map uses it.'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('discarding a new draft with a field focused writes nothing after the discard', async () => {
    const user = userEvent.setup()
    const draftId = freshId('draft')
    storeDraft(draftId, 'Ciornă', {})
    const view = await openNew(draftId)
    await user.type(input('Zau, Mureș'), '6') // the cursor stays in the field
    await chooseFromMenu('Discard the draft')
    // The value typed is committed first: the draft now holds one, so it asks.
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('“Ciornă” has 1 value, kept only in this browser.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Discard the draft' }))
    await waitFor(() => expect(router.navigate).toHaveBeenCalledWith({ to: '/maps/datasets', search: lang(), ignoreBlocker: true }))
    await act(async () => {
      flushHeldDeletes()
    })
    await waitFor(() => expect(localStorage.getItem(draftKey(draftId))).toBeNull())
    // The page goes (the move to the list): no field left with text to write back.
    view.unmount()
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
    expect(localStorage.getItem(draftKey(draftId))).toBeNull()
    expect(toastTexts()).not.toContain('The draft “Ciornă” stays in this browser, in Data series.')
  })
})
