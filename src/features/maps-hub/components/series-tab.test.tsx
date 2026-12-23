import type { ReactNode } from 'react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { AdvancedMapDatasetsApiError } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api'
import type { AdvancedMapDatasetConnection, AdvancedMapDatasetDetail, AdvancedMapDatasetSummary } from '@/features/advanced-map-datasets/api/schemas'
import { advancedMapDatasetsKeys } from '@/features/advanced-map-datasets/hooks/use-advanced-map-datasets'
import { ADVANCED_MAP_DATASET_UAT_DIRECTORY_KEY } from '@/features/advanced-map-datasets/hooks/use-advanced-map-dataset-uat-directory'
import { consumeDatasetCloneHandoff } from '@/features/advanced-map-datasets/store/dataset-clone-handoff'
import { getAdvancedMapDatasetDraftStorageKey } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store'
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas'
import { flushHeldDeletes } from '../held-delete/held-delete'
import { validateSeriesHubSearch } from '../navigation/maps-search'
import { MapsHubPage } from './maps-hub-page'

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: true }))
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAuth: () => auth,
  useOptionalUser: () => (auth.isSignedIn ? { id: 'u1' } : null),
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}))

const api = vi.hoisted(() => ({
  listAdvancedMapDatasets: vi.fn(),
  listPublicAdvancedMapDatasets: vi.fn(),
  prepareAdvancedMapDatasetDelete: vi.fn(),
  updateAdvancedMapDatasetMetadata: vi.fn(),
  getAdvancedMapDataset: vi.fn(),
  getPublicAdvancedMapDataset: vi.fn(),
}))
vi.mock('@/features/advanced-map-datasets/api/advanced-map-datasets-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...api,
}))

const mapsApi = vi.hoisted(() => ({ listAdvancedMapAnalyticsMaps: vi.fn() }))
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...mapsApi,
}))

type ToastOptions = { readonly action?: { readonly label: string; readonly onClick: () => void }; readonly onAutoClose?: () => void; readonly onDismiss?: () => void }
const sonner = vi.hoisted(() => {
  let next = 0
  const toast = Object.assign(
    vi.fn((_message: string, _options?: ToastOptions) => {
      next += 1
      return next
    }),
    { error: vi.fn(), dismiss: vi.fn() },
  )
  return { toast }
})
vi.mock('sonner', () => ({ toast: sonner.toast }))

let ids = 0
/** A fresh id per test: held deletes and private locks live at module level. */
const freshId = (name: string) => `${name}-${(ids += 1)}`

const series = (overrides: Partial<AdvancedMapDatasetSummary> & { readonly id: string }): AdvancedMapDatasetSummary => ({
  userId: 'u1',
  publicId: null,
  title: 'Serie',
  description: null,
  markdown: null,
  markdownText: null,
  unit: 'lei',
  visibility: 'private',
  rowCount: 0,
  referenceCount: 0,
  replacedAt: null,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-02T10:00:00Z',
  ...overrides,
})

const detail = (summary: AdvancedMapDatasetSummary): AdvancedMapDatasetDetail => ({ ...summary, rows: [{ sirutaCode: '1017', valueNumber: '12.5', valueJson: null }] })

const connection = (nodes: readonly AdvancedMapDatasetSummary[], totalCount = nodes.length): AdvancedMapDatasetConnection => ({
  nodes: [...nodes],
  pageInfo: { totalCount, hasNextPage: totalCount > nodes.length, hasPreviousPage: false },
})

const ownMap = (id: string, title: string): AdvancedMapAnalyticsMapSummary => ({
  id,
  title,
  description: null,
  state: 'private',
  publicId: null,
  snapshotCount: 1,
  lastSnapshotId: `${id}-s1`,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-02T10:00:00Z',
})

const draftKey = (draftId: string, userId = 'u1') => getAdvancedMapDatasetDraftStorageKey(JSON.stringify([userId, `draft:${draftId}`]))
const storeDraft = (draftId: string, title: string, values: number) =>
  localStorage.setItem(
    draftKey(draftId),
    JSON.stringify({ state: { title, rows: Array.from({ length: values }, (_, index) => ({ sirutaCode: String(index + 1), valueNumber: '1' })), updatedAt: '2026-12-08T10:00:00Z' }, version: 1 }),
  )

function open(initial = '/maps/datasets?lang=en', setup?: (queryClient: QueryClient) => void) {
  const queryClient = createTestQueryClient()
  setup?.(queryClient)
  const root = createRootRoute({ component: Outlet })
  const stub = (to: string) => createRoute({ getParentRoute: () => root, path: to, component: () => <p>at {to}</p> })
  const hub = createRoute({ getParentRoute: () => root, path: 'maps/datasets', validateSearch: validateSeriesHubSearch, component: () => <MapsHubPage tab="series" /> })
  const router = createRouter({
    routeTree: root.addChildren([
      hub,
      stub('maps/datasets/new'),
      stub('maps/datasets/$datasetId'),
      stub('maps/datasets/public/$publicId'),
      stub('maps/editor'),
      stub('maps/editor/new'),
      stub('maps/editor/$mapId'),
    ]),
    history: createMemoryHistory({ initialEntries: [initial] }),
  })
  render(<RouterProvider router={router} />, { queryClient })
  return { router, queryClient }
}

/** Radix opens a menu on Enter; its items select on click. */
async function chooseFromMenu(title: string, item: string, role: 'menuitem' | 'menuitemradio' = 'menuitem') {
  fireEvent.keyDown(await screen.findByRole('button', { name: `Actions for “${title}”` }), { key: 'Enter' })
  const menuItem = await screen.findByRole(role, { name: item })
  await act(async () => {
    fireEvent.click(menuItem)
  })
}

const lastToastOptions = () => sonner.toast.mock.lastCall?.[1]

const search = (router: ReturnType<typeof open>['router']) => router.state.location.search as Record<string, unknown>

beforeEach(() => {
  auth.isLoaded = true
  auth.isSignedIn = true
  localStorage.clear()
  api.listPublicAdvancedMapDatasets.mockResolvedValue(connection([]))
  mapsApi.listAdvancedMapAnalyticsMaps.mockResolvedValue([])
})

afterEach(async () => {
  flushHeldDeletes()
  await act(async () => undefined)
  localStorage.clear()
  vi.clearAllMocks()
})

describe('the series tab', () => {
  it('own rows link to the series page with lang; the values are a number, the sentence in the tooltip', async () => {
    const id = freshId('d')
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id, title: 'Șomaj', rowCount: 214, visibility: 'unlisted' })]))
    open()
    expect(await screen.findByRole('link', { name: 'Șomaj' })).toHaveAttribute('href', `/maps/datasets/${id}?lang=en`)
    expect(api.listAdvancedMapDatasets).toHaveBeenCalledWith({ limit: 100, offset: 0 })
    expect(api.listPublicAdvancedMapDatasets).not.toHaveBeenCalled()
    expect(screen.getAllByText('Unlisted').length).toBeGreaterThan(0)
    expect(screen.getByTitle('214 values')).toHaveTextContent('214')
  })

  it('rows show „214 din 3.186” only when the UAT directory is cached, else „214 de valori”', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id: freshId('d'), title: 'Șomaj', rowCount: 214 })]))
    open('/maps/datasets?lang=en', (queryClient) => {
      queryClient.setQueryDefaults(ADVANCED_MAP_DATASET_UAT_DIRECTORY_KEY, { gcTime: Infinity })
      queryClient.setQueryData(ADVANCED_MAP_DATASET_UAT_DIRECTORY_KEY, { rows: Array.from({ length: 3186 }, () => ({})), bySirutaCode: new Map() })
    })
    await screen.findByRole('link', { name: 'Șomaj' })
    expect(screen.getByTitle('214 of 3,186 UATs have a value')).toHaveTextContent('214')
    expect(screen.queryByTitle('214 values')).toBeNull()
  })

  it('never imports the preview dialog', () => {
    const readSource = (file: string) => readFileSync(path.join(process.cwd(), 'src/features/maps-hub/components', file), 'utf8')
    expect(readSource('series-tab.tsx') + readSource('series-row.tsx')).not.toMatch(/uploaded-map-dataset-dialog|map-analytics-workspace/)
  })

  it('an empty list offers a new series and an import, each a fresh draft with lang', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([]))
    const { router } = open()
    expect(await screen.findByText('You have no data series yet.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Import from a file' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/maps/datasets/new'))
    expect(search(router)).toMatchObject({ lang: 'en', import: 1, draftId: expect.any(String) })
    const firstDraft = search(router).draftId

    await act(() => router.navigate({ to: '/maps/datasets', search: { lang: 'en' } }))
    fireEvent.click(await screen.findByRole('button', { name: 'New data series' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/maps/datasets/new'))
    expect(search(router)).toMatchObject({ lang: 'en', draftId: expect.any(String) })
    expect(search(router).draftId).not.toBe(firstDraft)
    expect(search(router)).not.toHaveProperty('import')
  })

  it('scope is in the address; the public list failing alone says so', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id: freshId('d'), title: 'A mea' })]))
    api.listPublicAdvancedMapDatasets.mockRejectedValue(new AdvancedMapDatasetsApiError('upstream timeout', 502))
    const { router } = open('/maps/datasets?lang=en&q=zz&sort=name')
    await screen.findByRole('searchbox')

    fireEvent.click(screen.getByRole('button', { name: 'Public series' }))
    await waitFor(() => expect(search(router)).toMatchObject({ scope: 'public', lang: 'en' }))
    expect(search(router).q).toBeUndefined()
    expect(search(router).sort).toBeUndefined()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't load the public series.")
    expect(alert).not.toHaveTextContent('upstream')

    fireEvent.click(screen.getByRole('button', { name: 'Mine' }))
    expect(await screen.findByRole('link', { name: 'A mea' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('public rows open the public page and offer a copy of your own, made from the public read', async () => {
    const publicId = freshId('p')
    const shared = series({ id: publicId, publicId, title: 'Sate', visibility: 'public', userId: 'u2' })
    api.listPublicAdvancedMapDatasets.mockResolvedValue(connection([shared]))
    api.getPublicAdvancedMapDataset.mockResolvedValue(detail(shared))
    const { router } = open('/maps/datasets?lang=en&scope=public')
    expect(await screen.findByRole('link', { name: 'Sate' })).toHaveAttribute('href', `/maps/datasets/public/${publicId}?lang=en`)
    expect(api.listAdvancedMapDatasets).not.toHaveBeenCalled()

    await chooseFromMenu('Sate', 'Make your own copy')
    await waitFor(() => expect(router.state.location.pathname).toBe('/maps/datasets/new'))
    expect(api.getPublicAdvancedMapDataset).toHaveBeenCalledWith(publicId)
    expect(api.getAdvancedMapDataset).not.toHaveBeenCalled()
    const { cloneRef, draftId, lang } = search(router)
    expect(lang).toBe('en')
    expect(typeof draftId).toBe('string')
    expect(consumeDatasetCloneHandoff(String(cloneRef))?.title).toContain('Sate')
  })

  it('„Folosește într-o hartă nouă” starts a map with the series, keeping lang', async () => {
    // A UUID: the map's state accepts no other series id.
    const id = '33333333-3333-4333-8333-333333333333'
    const own = series({ id, title: 'Șomaj' })
    api.listAdvancedMapDatasets.mockResolvedValue(connection([own]))
    api.getAdvancedMapDataset.mockResolvedValue(detail(own))
    const { router } = open()
    await chooseFromMenu('Șomaj', 'Use in a new map')
    await waitFor(() => expect(router.state.location.pathname).toBe('/maps/editor/new'))
    expect(search(router).lang).toBe('en')
    expect(consumeMapCloneHandoff(String(search(router).cloneRef))?.mapState.series[0]).toMatchObject({ datasetId: id })
  })

  it('deletes with undo: asked first when it holds values; the row leaves and the DELETE waits; undo brings it back', async () => {
    const id = freshId('d')
    const send = vi.fn(() => Promise.resolve())
    api.prepareAdvancedMapDatasetDelete.mockResolvedValue({ send })
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id, title: 'Cu valori', rowCount: 3 })]))
    open()
    await chooseFromMenu('Cu valori', 'Delete')
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete the data series?')
    expect(dialog).toHaveTextContent('“Cu valori” has 3 values.')
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    })

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Cu valori' })).toBeNull())
    expect(api.prepareAdvancedMapDatasetDelete).toHaveBeenCalledWith(id)
    expect(sonner.toast).toHaveBeenCalledWith('The series “Cu valori” was deleted.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }))
    expect(send).not.toHaveBeenCalled()

    act(() => lastToastOptions()?.action?.onClick())
    expect(await screen.findByRole('link', { name: 'Cu valori' })).toBeInTheDocument()
    await act(async () => lastToastOptions()?.onDismiss?.())
    expect(send).not.toHaveBeenCalled()
  })

  it('a sent delete leaves every cached list before the refetch answers, and drops the series’ own read', async () => {
    const id = freshId('d')
    const send = vi.fn(() => Promise.resolve())
    api.prepareAdvancedMapDatasetDelete.mockResolvedValue({ send })
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id, title: 'Goală' }), series({ id: freshId('d'), title: 'Rămâne' })]))
    const { queryClient } = open()
    await screen.findByRole('link', { name: 'Goală' })
    queryClient.setQueryDefaults(advancedMapDatasetsKeys.ownerDetail(id), { gcTime: Infinity })
    queryClient.setQueryData(advancedMapDatasetsKeys.ownerDetail(id), detail(series({ id })))
    const tab = () => screen.getByRole('link', { name: /Data series/ })
    expect(tab()).toHaveTextContent('Data series2')

    await chooseFromMenu('Goală', 'Delete')
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(tab()).toHaveTextContent('Data series1'))
    api.listAdvancedMapDatasets.mockReturnValue(new Promise(() => undefined))
    await act(async () => lastToastOptions()?.onAutoClose?.())

    expect(send).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(api.listAdvancedMapDatasets).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('link', { name: 'Goală' })).toBeNull()
    expect(tab()).toHaveTextContent('Data series1')
    expect(queryClient.getQueryData(advancedMapDatasetsKeys.ownerDetail(id))).toBeUndefined()
  })

  it('a refused held delete brings the row back with the maps', async () => {
    const id = freshId('d')
    const refusal = new AdvancedMapDatasetsApiError('Used by Harta altcuiva', 409, undefined, { referencingMaps: [{ mapId: 'm1' }, { mapId: 'm9' }] }, 'DatasetInUseError')
    api.prepareAdvancedMapDatasetDelete.mockResolvedValue({ send: () => Promise.reject(refusal) })
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id, title: 'Folosită' })]))
    mapsApi.listAdvancedMapAnalyticsMaps.mockResolvedValue([ownMap('m1', 'Own map')])
    open()
    await chooseFromMenu('Folosită', 'Delete')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Folosită' })).toBeNull())
    await act(async () => lastToastOptions()?.onAutoClose?.())

    const dialog = await screen.findByRole('dialog', { name: 'The series is used in 2 maps' })
    expect(await within(dialog).findByRole('link', { name: /Own map/ })).toHaveAttribute('href', '/maps/editor/m1?lang=en')
    expect(dialog).toHaveTextContent('and in 1 map of other people')
    expect(dialog).not.toHaveTextContent('altcuiva')
    expect(sonner.toast.error).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByRole('link', { name: 'Folosită' })).toBeInTheDocument()
  })

  it('a delete that cannot be prepared says, in general words, that nothing was deleted', async () => {
    api.prepareAdvancedMapDatasetDelete.mockRejectedValue(new TypeError('Failed to fetch'))
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id: freshId('d'), title: 'Rămâne' })]))
    open()
    await chooseFromMenu('Rămâne', 'Delete')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("“Rămâne” wasn't deleted. Try again."))
    expect(sonner.toast).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Rămâne' })).toBeInTheDocument()
  })

  it('a delete that cannot be prepared because sign-in lapsed asks to sign in again', async () => {
    api.prepareAdvancedMapDatasetDelete.mockRejectedValue(new ApiAuthRequiredError())
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id: freshId('d'), title: 'Rămâne' })]))
    open()
    await chooseFromMenu('Rămâne', 'Delete')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith('Sign in again to delete the series.'))
    expect(sonner.toast).not.toHaveBeenCalled()
  })

  it('a draft with only a description shows in the strip as „Serie fără titlu”', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([]))
    localStorage.setItem(draftKey('described'), JSON.stringify({ state: { title: '', description: 'Rata șomajului', rows: [] }, version: 1 }))
    open()
    const strip = await screen.findByRole('region', { name: 'Unsaved drafts' })
    expect(within(strip).getByText('Untitled series')).toBeInTheDocument()
    expect(within(strip).getByRole('link', { name: 'Continue the draft “Untitled series”' })).toBeInTheDocument()
  })

  it('a refused switch to private says why and locks „Privată”; another visibility says it with undo', async () => {
    const id = freshId('d')
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id, title: 'Publică', visibility: 'public', publicId: freshId('p') })]))
    api.updateAdvancedMapDatasetMetadata.mockRejectedValueOnce(new AdvancedMapDatasetsApiError('in use', 409, undefined, undefined, 'DatasetInUseError'))
    open()
    await chooseFromMenu('Publică', 'Private', 'menuitemradio')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("It can't be private: a public map uses it."))
    expect(api.updateAdvancedMapDatasetMetadata).toHaveBeenCalledWith(id, { visibility: 'private' })

    fireEvent.keyDown(screen.getByRole('button', { name: 'Actions for “Publică”' }), { key: 'Enter' })
    expect(await screen.findByRole('menuitemradio', { name: 'Private' })).toHaveAttribute('data-disabled')
    expect(screen.getByText("A public map uses it, so it can't be private.")).toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })

    api.updateAdvancedMapDatasetMetadata.mockResolvedValue(detail(series({ id, title: 'Publică', visibility: 'unlisted' })))
    await chooseFromMenu('Publică', 'Unlisted', 'menuitemradio')
    await waitFor(() =>
      expect(sonner.toast).toHaveBeenCalledWith('“Publică” is now unlisted.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })),
    )
    expect(api.updateAdvancedMapDatasetMetadata).toHaveBeenLastCalledWith(id, { visibility: 'unlisted' })
  })

  it('sorts by name and filters, both in the address', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection(Array.from({ length: 9 }, (_, index) => series({ id: freshId('d'), title: `Serie ${index + 1}`, updatedAt: `2026-11-0${index + 1}T10:00:00Z` }))))
    const { router } = open()
    await screen.findByRole('link', { name: 'Serie 1' })
    // The latest change first.
    expect(screen.getAllByRole('link', { name: /^Serie \d$/ })[0]).toHaveTextContent('Serie 9')
    fireEvent.click(screen.getByRole('button', { name: 'Name' }))
    await waitFor(() => expect(search(router)).toMatchObject({ sort: 'name', lang: 'en' }))
    await waitFor(() => expect(screen.getAllByRole('link', { name: /^Serie \d$/ })[0]).toHaveTextContent('Serie 1'))
    expect(screen.getAllByRole('link', { name: /^Serie \d$/ })[8]).toHaveTextContent('Serie 9')

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search your series' }), { target: { value: 'zzz' } })
    await waitFor(() => expect(search(router)).toMatchObject({ q: 'zzz' }))
    expect(screen.getByText('No series matches “zzz”.')).toBeInTheDocument()
  })

  it('a search over part of the list says so and loads the rest on request', async () => {
    const first = Array.from({ length: 100 }, (_, index) => series({ id: freshId('d'), title: `Prima ${index}` }))
    const rest = Array.from({ length: 50 }, (_, index) => series({ id: freshId('d'), title: `Ultima ${index}` }))
    api.listAdvancedMapDatasets.mockImplementation(async ({ offset }: { readonly offset: number }) =>
      offset === 0 ? connection(first, 150) : { nodes: rest, pageInfo: { totalCount: 150, hasNextPage: false, hasPreviousPage: true } },
    )
    open('/maps/datasets?lang=en&q=Ultima')
    expect(await screen.findByText('Searching in 100 of 150')).toBeInTheDocument()
    expect(screen.getByText('No series matches “Ultima”.')).toBeInTheDocument()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load the rest' }))
    })
    expect(api.listAdvancedMapDatasets).toHaveBeenLastCalledWith({ limit: 100, offset: 100 })
    expect(await screen.findByRole('link', { name: 'Ultima 0' })).toBeInTheDocument()
    expect(screen.queryByText(/Searching in/)).toBeNull()
  })

  it('two pages that repeat a series show it once', async () => {
    const repeated = series({ id: freshId('d'), title: 'Repetată' })
    const first = [repeated, ...Array.from({ length: 99 }, (_, index) => series({ id: freshId('d'), title: `Prima ${index}` }))]
    api.listAdvancedMapDatasets.mockImplementation(async ({ offset }: { readonly offset: number }) =>
      offset === 0 ? connection(first, 101) : { nodes: [repeated, series({ id: freshId('d'), title: 'Repetată și ea' })], pageInfo: { totalCount: 101, hasNextPage: false, hasPreviousPage: true } },
    )
    open('/maps/datasets?lang=en&q=Repetat')
    await screen.findByText('Searching in 100 of 101')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load the rest' }))
    })
    expect(await screen.findByRole('link', { name: 'Repetată și ea' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Repetată' })).toHaveLength(1)
  })

  it('advances from the requested limit with a held delete and a duplicate across pages', async () => {
    const first = Array.from({ length: 100 }, (_, index) => series({ id: freshId('d'), title: `Prima ${index}` }))
    api.prepareAdvancedMapDatasetDelete.mockResolvedValue({ send: vi.fn() })
    api.listAdvancedMapDatasets.mockImplementation(async ({ offset }: { readonly offset: number }) =>
      offset === 0 ? connection(first, 130) : { nodes: [first[99], series({ id: freshId('d'), title: 'Nouă' })], pageInfo: { totalCount: 130, hasNextPage: true, hasPreviousPage: true } },
    )
    const { router } = open('/maps/datasets?lang=en&n=100')
    await chooseFromMenu('Prima 0', 'Delete')
    await screen.findByText('99 of 129')
    const undo = lastToastOptions()?.action
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    await waitFor(() => expect(search(router).n).toBe(120))
    expect(await screen.findByText('100 of 129')).toBeInTheDocument()
    expect(screen.getByText('Nouă')).toBeInTheDocument()
    act(() => undo?.onClick())
  })

  it('a failed read of the next page says so and keeps the rows already read', async () => {
    const first = Array.from({ length: 100 }, (_, index) => series({ id: freshId('d'), title: `Prima ${index}` }))
    api.listAdvancedMapDatasets.mockImplementation(async ({ offset }: { readonly offset: number }) => {
      if (offset === 0) return connection(first, 130)
      throw new AdvancedMapDatasetsApiError('upstream timeout', 502)
    })
    open('/maps/datasets?lang=en&n=100')
    await screen.findByText('100 of 130')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    })
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("The rest of the list couldn't be read. Try again."))
    expect(String(sonner.toast.error.mock.calls[0][0])).not.toContain('upstream')
    expect(screen.getAllByRole('link', { name: /^Prima \d+$/ })).toHaveLength(100)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('„Arată încă 20” reveals the loaded rows first, then reads the next page', async () => {
    const first = Array.from({ length: 100 }, (_, index) => series({ id: freshId('d'), title: `Prima ${index}` }))
    api.listAdvancedMapDatasets.mockImplementation(async ({ offset }: { readonly offset: number }) =>
      offset === 0 ? connection(first, 130) : { nodes: [series({ id: freshId('d'), title: 'De pe pagina 2', updatedAt: '2026-10-01T10:00:00Z' })], pageInfo: { totalCount: 130, hasNextPage: true, hasPreviousPage: true } },
    )
    const { router } = open('/maps/datasets?lang=en&n=80')
    await screen.findByText('80 of 130')
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    await waitFor(() => expect(search(router).n).toBe(100))
    expect(api.listAdvancedMapDatasets).toHaveBeenCalledTimes(1)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    })
    await waitFor(() => expect(search(router).n).toBe(120))
    expect(api.listAdvancedMapDatasets).toHaveBeenLastCalledWith({ limit: 100, offset: 100 })
    expect(await screen.findByRole('link', { name: 'De pe pagina 2' })).toBeInTheDocument()
  })

  it('the drafts of this browser sit under the list; „Continuă” opens one, with lang', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([series({ id: freshId('d'), title: 'Salvată' })]))
    storeDraft('a', 'Șomaj', 2)
    storeDraft('b', '', 1)
    localStorage.setItem(draftKey('c', 'u2'), JSON.stringify({ state: { title: 'Alt cont', rows: [] }, version: 1 }))
    open()
    const strip = await screen.findByRole('region', { name: 'Unsaved drafts' })
    expect(strip).toHaveTextContent('Kept only in this browser, until you save them.')
    expect(within(strip).getByRole('link', { name: 'Continue the draft “Șomaj”' })).toHaveAttribute('href', '/maps/datasets/new?draftId=a&lang=en')
    expect(within(strip).getByText('Untitled series')).toBeInTheDocument()
    expect(strip).not.toHaveTextContent('Alt cont')
    // Under a short list, no jump to the drafts.
    expect(screen.queryByRole('button', { name: /unsaved draft/ })).toBeNull()
  })

  it('past 8 rows, a jump to the drafts sits beside the search', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection(Array.from({ length: 9 }, (_, index) => series({ id: freshId('d'), title: `Serie ${index}` }))))
    storeDraft('a', 'Șomaj', 0)
    storeDraft('b', 'Sate', 0)
    open()
    expect(await screen.findByRole('button', { name: '2 unsaved drafts' })).toBeInTheDocument()
  })

  it('discarding a draft is held like a delete; once sent it does not come back in this tab', async () => {
    api.listAdvancedMapDatasets.mockResolvedValue(connection([]))
    storeDraft('a', 'Șomaj', 2)
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Discard the draft “Șomaj”' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Discard the draft?')
    expect(dialog).toHaveTextContent('“Șomaj” has 2 values, kept only in this browser.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard the draft' }))

    await waitFor(() => expect(screen.queryByText('Șomaj')).toBeNull())
    expect(sonner.toast).toHaveBeenCalledWith('The draft “Șomaj” was deleted.', expect.anything())
    expect(localStorage.getItem(draftKey('a'))).not.toBeNull()

    await act(async () => lastToastOptions()?.onAutoClose?.())
    expect(localStorage.getItem(draftKey('a'))).toBeNull()
    // The strip read the storage again without a 'storage' event.
    expect(screen.queryByText('Șomaj')).toBeNull()
  })

  it('a signed-out reader is asked to sign in', async () => {
    auth.isSignedIn = false
    open()
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to add your own data' })).toBeInTheDocument()
    expect(api.listAdvancedMapDatasets).not.toHaveBeenCalled()
  })
})
