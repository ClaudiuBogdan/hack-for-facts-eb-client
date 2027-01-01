import type { ReactNode } from 'react'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createTestQueryClient, fireEvent, render, screen, waitFor, within } from '@/test/test-utils'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import type { AdvancedMapAnalyticsMapSummary, AdvancedMapAnalyticsSnapshot } from '@/features/advanced-map-analytics/api/schemas'
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics'
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff'
import { flushHeldDeletes } from '../held-delete/held-delete'
import { validateMapsHubSearch } from '../navigation/maps-search'
import { MapsHubPage } from './maps-hub-page'

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: true }))
vi.mock('@/lib/auth', () => ({
  useAuth: () => auth,
  useOptionalUser: () => (auth.isSignedIn ? { id: 'u1' } : null),
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}))

const api = vi.hoisted(() => ({
  listAdvancedMapAnalyticsMaps: vi.fn(),
  updateAdvancedMapAnalyticsMap: vi.fn(),
  prepareAdvancedMapAnalyticsMapDelete: vi.fn(),
  listAdvancedMapAnalyticsSnapshots: vi.fn(),
  getAdvancedMapAnalyticsMap: vi.fn(),
  getAdvancedMapAnalyticsSnapshot: vi.fn(),
}))
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...api,
}))

const publishCheck = vi.hoisted(() => ({ findPrivateSeriesInMap: vi.fn() }))
vi.mock('@/features/maps-hub/data/map-publish-check', () => publishCheck)

const locks = vi.hoisted(() => ({ clearPrivateLocks: vi.fn() }))
vi.mock('@/features/maps-hub/data/private-lock', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...locks,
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
/** A fresh id per test: held deletes live at module level. */
const freshId = (name: string) => `${name}-${(ids += 1)}`

const summary = (overrides: Partial<AdvancedMapAnalyticsMapSummary> & { readonly id: string }): AdvancedMapAnalyticsMapSummary => ({
  title: 'Hartă',
  description: null,
  state: 'private',
  publicId: null,
  snapshotCount: 1,
  lastSnapshotId: `${overrides.id}-s1`,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-02T10:00:00Z',
  ...overrides,
})

const snapshot = (overrides: Partial<AdvancedMapAnalyticsSnapshot>): AdvancedMapAnalyticsSnapshot => ({
  snapshotId: 's1',
  createdAt: '2026-11-02T10:00:00Z',
  schemaVersion: 1,
  stateAtSave: 'private',
  title: 'Hartă',
  description: null,
  config: AdvancedMapAnalyticsUrlStateSchema.parse({}),
  ...overrides,
})

function open(initial = '/maps/editor?lang=en') {
  const root = createRootRoute({ component: Outlet })
  const stub = (path: string) => createRoute({ getParentRoute: () => root, path, component: () => <p>at {path}</p> })
  const hub = createRoute({ getParentRoute: () => root, path: 'maps/editor', validateSearch: validateMapsHubSearch, component: () => <MapsHubPage tab="maps" /> })
  const router = createRouter({
    routeTree: root.addChildren([
      hub,
      stub('maps/editor/new'),
      stub('maps/editor/$mapId'),
      stub('maps/datasets'),
      stub('maps/datasets/$datasetId'),
      stub('maps/public/$mapId'),
      stub('map'),
    ]),
    history: createMemoryHistory({ initialEntries: [initial] }),
  })
  render(<RouterProvider router={router} />, { queryClient: createTestQueryClient() })
  return router
}

/** Radix opens a menu on Enter; its items select on click. */
async function chooseFromMenu(title: string, item: string) {
  fireEvent.keyDown(await screen.findByRole('button', { name: `Actions for “${title}”` }), { key: 'Enter' })
  const menuItem = await screen.findByRole('menuitem', { name: item })
  // The action's own awaits (a prepared delete, a PATCH) settle inside the act.
  await act(async () => {
    fireEvent.click(menuItem)
  })
}

const lastToastOptions = () => sonner.toast.mock.lastCall?.[1]

/** The copy opens on the new-map page through the clone handoff, in the reader's language. */
async function expectCopyOpened(router: ReturnType<typeof open>, mapName: string) {
  await waitFor(() => expect(router.state.location.pathname).toBe('/maps/editor/new'))
  const search = router.state.location.search as Record<string, unknown>
  expect(search.lang).toBe('en')
  expect(typeof search.cloneRef).toBe('string')
  expect(consumeMapCloneHandoff(String(search.cloneRef))?.mapState.mapName).toBe(mapName)
}

beforeEach(() => {
  auth.isLoaded = true
  auth.isSignedIn = true
})

afterEach(async () => {
  flushHeldDeletes()
  await act(async () => undefined)
  vi.clearAllMocks()
})

describe('the maps tab', () => {
  it('rows are links to the editor with lang; actions are visible buttons', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Șomaj pe județe' })])
    open()
    expect(await screen.findByRole('link', { name: 'Șomaj pe județe' })).toHaveAttribute('href', `/maps/editor/${id}?lang=en`)
    expect(screen.getByRole('button', { name: 'Actions for “Șomaj pe județe”' })).toBeVisible()
  })

  it('links a public map’s public page, with lang', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Publică', state: 'public', publicId: 'p1' })])
    open()
    const links = await screen.findAllByRole('link', { name: 'Open the public map “Publică”' })
    expect(links[0]).toHaveAttribute('href', '/maps/public/p1?lang=en')
  })

  // The test catalogue is the English source, where the server's default and the page's name read the same: the
  // empty title is the case that tells them apart.
  it('shows „Hartă fără titlu” for a map with no title of its own', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: '' }), summary({ id: freshId('m'), title: 'Untitled map' })])
    open()
    await waitFor(() => expect(screen.getAllByRole('link', { name: 'Untitled map' })).toHaveLength(2))
  })

  it('up to 8 rows offers no search', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue(Array.from({ length: 8 }, (_, index) => summary({ id: freshId('m'), title: `Hartă ${index}` })))
    open()
    await screen.findByRole('link', { name: 'Hartă 0' })
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('button', { name: /more$/ })).toBeNull()
  })

  it('past 8 rows offers search; past 20 shows „Arată încă 20” and grows n in the address', async () => {
    const many = Array.from({ length: 45 }, (_, index) => summary({ id: freshId('m'), title: `Hartă ${index}` }))
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue(many)
    const router = open()
    await screen.findByRole('link', { name: 'Hartă 0' })
    expect(screen.getByRole('searchbox', { name: 'Search maps' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /^Hartă \d+$/ })).toHaveLength(20)
    fireEvent.click(screen.getByRole('button', { name: 'Show 20 more' }))
    await waitFor(() => expect(router.state.location.search).toMatchObject({ n: 40, lang: 'en' }))
    expect(screen.getAllByRole('link', { name: /^Hartă \d+$/ })).toHaveLength(40)
    expect(screen.getByRole('button', { name: 'Show 5 more' })).toBeInTheDocument()
  })

  it('filters by name and says when nothing matches', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue(Array.from({ length: 9 }, (_, index) => summary({ id: freshId('m'), title: `Hartă ${index}` })))
    const router = open()
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search maps' }), { target: { value: 'zzz' } })
    await waitFor(() => expect(router.state.location.search).toMatchObject({ q: 'zzz', lang: 'en' }))
    expect(screen.getByText('No map matches “zzz”.')).toBeInTheDocument()
  })

  it('shows one row for a map the list repeats', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Dublă' }), summary({ id: freshId('m'), title: 'Alta' }), summary({ id, title: 'Dublă' })])
    open()
    await screen.findByRole('link', { name: 'Alta' })
    expect(screen.getAllByRole('link', { name: 'Dublă' })).toHaveLength(1)
  })

  it('keeps the search box while a query is in the address, so it can be cleared', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Una' })])
    const router = open('/maps/editor?lang=en&q=zzz')
    const box = await screen.findByRole('searchbox', { name: 'Search maps' })
    expect(box).toHaveValue('zzz')
    fireEvent.change(box, { target: { value: '' } })
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('q'))
    expect(await screen.findByRole('link', { name: 'Una' })).toBeInTheDocument()
  })

  it('„Creează o copie” opens the copy on the new-map page with lang, once per click in flight', async () => {
    const id = freshId('m')
    const map = summary({ id, title: 'Sursa', lastSnapshotId: 's1' })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([map])
    let answer: (value: unknown) => void = () => undefined
    api.getAdvancedMapAnalyticsMap.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const router = open()
    await screen.findByRole('link', { name: 'Sursa' })
    const push = vi.spyOn(router.history, 'push')
    await chooseFromMenu('Sursa', 'Make a copy')
    await chooseFromMenu('Sursa', 'Make a copy')
    // Astra A14: renamed in the hub since its last save, the map's title is the copy's name, not the version's.
    await act(async () => answer({ ...map, lastSnapshot: snapshot({ config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Din ultima' }) }) }))
    await expectCopyOpened(router, 'Sursa (copy)')
    // The second click, made while the map was being read, made no second copy.
    expect(push).toHaveBeenCalledTimes(1)
  })

  it.each([
    { case: '„Buget 2025”', title: 'Buget 2025', copyName: 'Buget 2025 (copy)' },
    { case: 'an untitled map (the server’s „Untitled map”)', title: 'Untitled map', copyName: '' },
  ])('owner 10 Dec: the copy of $case is named „$copyName”, from the map’s title', async ({ title, copyName }) => {
    const id = freshId('m')
    const map = summary({ id, title, lastSnapshotId: 's1' })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([map])
    api.getAdvancedMapAnalyticsMap.mockResolvedValue({ ...map, lastSnapshot: snapshot({ config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Din versiune' }) }) })
    const router = open()
    // An untitled map shows as „Untitled map” in English too.
    await screen.findByRole('link', { name: title })
    await chooseFromMenu(title, 'Make a copy')
    await expectCopyOpened(router, copyName)
  })

  it('renames with the trimmed title; an empty title closes without a request', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Vechi' })])
    api.updateAdvancedMapAnalyticsMap.mockResolvedValue(summary({ id, title: 'Nou' }))
    open()
    await chooseFromMenu('Vechi', 'Rename')
    let dialog = await screen.findByRole('dialog', { name: 'Rename the map' })
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Title' }), { target: { value: '   ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save the title' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.updateAdvancedMapAnalyticsMap).not.toHaveBeenCalled()

    await chooseFromMenu('Vechi', 'Rename')
    dialog = await screen.findByRole('dialog', { name: 'Rename the map' })
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Title' }), { target: { value: '  Nou  ' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save the title' }))
    })
    expect(api.updateAdvancedMapAnalyticsMap).toHaveBeenCalledWith(id, expect.objectContaining({ title: 'Nou' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('the count beside the tab drops while a delete is held and comes back on undo', async () => {
    api.prepareAdvancedMapAnalyticsMapDelete.mockResolvedValue({ send: vi.fn(() => Promise.resolve()) })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Prima', snapshotCount: 0 }), summary({ id: freshId('m'), title: 'A doua' })])
    open()
    await screen.findByRole('link', { name: 'Prima' })
    const tab = () => within(screen.getByRole('heading', { level: 1 })).getByRole('link')
    expect(tab()).toHaveTextContent('Maps2')
    await chooseFromMenu('Prima', 'Delete')
    await waitFor(() => expect(tab()).toHaveTextContent('Maps1'))
    act(() => lastToastOptions()?.action?.onClick())
    await waitFor(() => expect(tab()).toHaveTextContent('Maps2'))
  })

  it('an interrupted delete says so in words, never the error’s message', async () => {
    api.prepareAdvancedMapAnalyticsMapDelete.mockResolvedValue({ send: () => Promise.reject(new TypeError('Failed to fetch')) })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Rețea', snapshotCount: 0 })])
    open()
    await chooseFromMenu('Rețea', 'Delete')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Rețea' })).toBeNull())
    await act(async () => lastToastOptions()?.onAutoClose?.())
    expect(sonner.toast.error).toHaveBeenCalledWith('The map “Rețea” may not have been deleted: the connection was interrupted. Check the list and try again.')
    expect(String(sonner.toast.error.mock.calls[0][0])).not.toContain('Failed to fetch')
  })

  it('deletes with undo: the row leaves at once and the DELETE waits', async () => {
    const id = freshId('m')
    const send = vi.fn(() => Promise.resolve())
    api.prepareAdvancedMapAnalyticsMapDelete.mockResolvedValue({ send })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'De șters', snapshotCount: 2 })])
    open()
    await chooseFromMenu('De șters', 'Delete')
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Delete the map?')
    expect(dialog).toHaveTextContent('“De șters” has 2 versions.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(screen.queryByRole('link', { name: 'De șters' })).toBeNull())
    expect(api.prepareAdvancedMapAnalyticsMapDelete).toHaveBeenCalledWith(id)
    expect(sonner.toast).toHaveBeenCalledWith('The map “De șters” was deleted.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) }))
    expect(send).not.toHaveBeenCalled()

    // Sent: out of the cached list before the refetch (which hangs here) answers, so the row never shows again.
    api.listAdvancedMapAnalyticsMaps.mockReturnValue(new Promise(() => undefined))
    await act(async () => lastToastOptions()?.onAutoClose?.())
    expect(send).toHaveBeenCalledTimes(1)
    expect(locks.clearPrivateLocks).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(api.listAdvancedMapAnalyticsMaps).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('link', { name: 'De șters' })).toBeNull()
    expect(screen.getByText('You have no maps yet.')).toBeInTheDocument()
  })

  it('a map with no saved version goes without a question, and undo brings it back', async () => {
    const send = vi.fn(() => Promise.resolve())
    api.prepareAdvancedMapAnalyticsMapDelete.mockResolvedValue({ send })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Goală', snapshotCount: 0, lastSnapshotId: null })])
    open()
    await chooseFromMenu('Goală', 'Delete')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Goală' })).toBeNull())
    expect(screen.queryByRole('alertdialog')).toBeNull()

    act(() => lastToastOptions()?.action?.onClick())
    expect(await screen.findByRole('link', { name: 'Goală' })).toBeInTheDocument()
    await act(async () => lastToastOptions()?.onDismiss?.())
    expect(send).not.toHaveBeenCalled()
  })

  it('a refused delete brings the row back and says why in words', async () => {
    api.prepareAdvancedMapAnalyticsMapDelete.mockResolvedValue({ send: () => Promise.reject(new ApiAuthRequiredError()) })
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Rămâne', snapshotCount: 0 })])
    open()
    await chooseFromMenu('Rămâne', 'Delete')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Rămâne' })).toBeNull())
    await act(async () => lastToastOptions()?.onAutoClose?.())
    expect(sonner.toast.error).toHaveBeenCalledWith('Sign in again to delete the map.')
    expect(locks.clearPrivateLocks).not.toHaveBeenCalled()
    expect(await screen.findByRole('link', { name: 'Rămâne' })).toBeInTheDocument()
    // An interrupted request may still have deleted it: the list is read again.
    await waitFor(() => expect(api.listAdvancedMapAnalyticsMaps).toHaveBeenCalledTimes(2))
  })

  it('refuses to publish a map with a private series and names it', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Ajutoare', lastSnapshotId: 's9' })])
    api.updateAdvancedMapAnalyticsMap.mockRejectedValue(new AdvancedMapAnalyticsApiError('Map references private dataset', 400, undefined, undefined, 'InvalidInputError'))
    publishCheck.findPrivateSeriesInMap.mockResolvedValue([{ id: 'd1', title: 'Asistență' }])
    const router = open()
    await chooseFromMenu('Ajutoare', 'Publish the map')

    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalled())
    expect(api.updateAdvancedMapAnalyticsMap).toHaveBeenCalledWith(id, expect.objectContaining({ state: 'public' }))
    expect(publishCheck.findPrivateSeriesInMap).toHaveBeenCalledWith({ mapId: id, lastSnapshotId: 's9' })
    expect(api.updateAdvancedMapAnalyticsMap.mock.invocationCallOrder[0]).toBeLessThan(publishCheck.findPrivateSeriesInMap.mock.invocationCallOrder[0])
    expect(sonner.toast.error).toHaveBeenCalledWith(expect.stringContaining('Asistență'), expect.objectContaining({ action: expect.anything() }))
    expect(sonner.toast.error.mock.calls[0][0]).not.toContain('Map references')

    // „Deschide seria” goes to the series, saying which map sent the reader there, in their language.
    act(() => (sonner.toast.error.mock.calls[0][1] as ToastOptions).action?.onClick())
    await waitFor(() => expect(router.state.location.pathname).toBe('/maps/datasets/d1'))
    expect(router.state.location.search).toMatchObject({ from: id, lang: 'en' })
    expect(locks.clearPrivateLocks).not.toHaveBeenCalled()
  })

  it('a server refusal to publish says why in words when no series is named', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Ajutoare' })])
    api.updateAdvancedMapAnalyticsMap.mockRejectedValue(new AdvancedMapAnalyticsApiError('Map references private dataset', 400, undefined, undefined, 'InvalidInputError'))
    publishCheck.findPrivateSeriesInMap.mockResolvedValue([])
    open()
    await chooseFromMenu('Ajutoare', 'Publish the map')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("The map can't be published: it uses a data series that isn't public or is no longer available."))
  })

  it('a failed check after the refusal gives the general wording', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Ajutoare' })])
    api.updateAdvancedMapAnalyticsMap.mockRejectedValue(new AdvancedMapAnalyticsApiError('Map references private dataset', 400, undefined, undefined, 'InvalidInputError'))
    publishCheck.findPrivateSeriesInMap.mockRejectedValue(new TypeError('Failed to fetch'))
    open()
    await chooseFromMenu('Ajutoare', 'Publish the map')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("The map can't be published: it uses a data series that isn't public or is no longer available."))
    expect(sonner.toast.error).toHaveBeenCalledTimes(1)
  })

  it('an account that may not publish is told so, with no further request', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id: freshId('m'), title: 'Ajutoare' })])
    api.updateAdvancedMapAnalyticsMap.mockRejectedValue(new AdvancedMapAnalyticsApiError('Forbidden', 403, undefined, undefined, 'ForbiddenError'))
    open()
    await chooseFromMenu('Ajutoare', 'Publish the map')
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("Your account can't publish maps."))
    expect(publishCheck.findPrivateSeriesInMap).not.toHaveBeenCalled()
  })

  it('a published map says so, with undo', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Ajutoare' })])
    api.updateAdvancedMapAnalyticsMap.mockResolvedValue(summary({ id, title: 'Ajutoare', state: 'public', publicId: 'p1' }))
    open()
    await chooseFromMenu('Ajutoare', 'Publish the map')
    await waitFor(() => expect(sonner.toast).toHaveBeenCalledWith('“Ajutoare” is now public.', expect.objectContaining({ action: expect.objectContaining({ label: 'Undo' }) })))
    expect(locks.clearPrivateLocks).toHaveBeenCalledTimes(1)
  })

  it('versions dialog says the visibility in words, not the raw enum', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Cu versiuni', snapshotCount: 2, lastSnapshotId: 's2' })])
    api.listAdvancedMapAnalyticsSnapshots.mockResolvedValue({
      snapshots: [snapshot({ snapshotId: 's2', stateAtSave: 'public' }), snapshot({ snapshotId: 's1', stateAtSave: 'private', createdAt: '2026-10-01T10:00:00Z' })],
      page: 1,
      pageSize: 20,
      total: 2,
      hasNextPage: false,
    })
    open()
    await chooseFromMenu('Cu versiuni', 'Copy from another version…')
    const dialog = await screen.findByRole('dialog', { name: 'Copy from another version' })
    await within(dialog).findByText('Version 1')
    expect(dialog).toHaveTextContent('Private')
    expect(dialog).toHaveTextContent('Public')
    expect(within(dialog).queryByText('private')).toBeNull()
    expect(within(dialog).queryByText('public')).toBeNull()
    expect(within(dialog).getAllByRole('button', { name: 'Copy' })).toHaveLength(2)
  })

  it('versions dialog: a version that cannot be read makes no copy, and never an empty one', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Veche', snapshotCount: 2, lastSnapshotId: 'v2' })])
    api.listAdvancedMapAnalyticsSnapshots.mockResolvedValue({ snapshots: [snapshot({ snapshotId: 'v2' }), snapshot({ snapshotId: 'v1' })], page: 1, pageSize: 20, total: 2, hasNextPage: false })
    api.getAdvancedMapAnalyticsSnapshot.mockRejectedValueOnce(new Error('unreadable'))
    const router = open()
    await chooseFromMenu('Veche', 'Copy from another version…')
    fireEvent.click((await screen.findAllByRole('button', { name: 'Copy' }))[1]!)
    await waitFor(() => expect(sonner.toast.error).toHaveBeenCalledWith("The copy couldn't be made. Try again."))
    expect(router.state.location.pathname).toBe('/maps/editor')
  })

  it('versions dialog: „Arată încă” reads the next page, and „Copiază” opens that version as a copy with lang', async () => {
    const id = freshId('m')
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary({ id, title: 'Lungă', snapshotCount: 25, lastSnapshotId: 'v25' })])
    const version = (number: number) => snapshot({ snapshotId: `v${number}`, config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: `Versiunea ${number}` }) })
    api.listAdvancedMapAnalyticsSnapshots.mockImplementation(async (_mapId: string, { page }: { readonly page: number }) =>
      page === 1
        ? { snapshots: Array.from({ length: 20 }, (_, index) => version(25 - index)), page: 1, pageSize: 20, total: 25, hasNextPage: true }
        : { snapshots: Array.from({ length: 5 }, (_, index) => version(5 - index)), page: 2, pageSize: 20, total: 25, hasNextPage: false },
    )
    const router = open()
    await chooseFromMenu('Lungă', 'Copy from another version…')
    const dialog = await screen.findByRole('dialog', { name: 'Copy from another version' })
    await within(dialog).findByText('Version 6')
    expect(within(dialog).queryByText('Version 5')).toBeNull()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Show 5 more' }))
    await within(dialog).findByText('Version 1')
    expect(api.listAdvancedMapAnalyticsSnapshots).toHaveBeenCalledWith(id, { page: 2, pageSize: 20 })
    expect(within(dialog).queryByRole('button', { name: /more$/ })).toBeNull()

    const copies = within(dialog).getAllByRole('button', { name: 'Copy' })
    expect(copies).toHaveLength(25)
    api.getAdvancedMapAnalyticsSnapshot.mockResolvedValueOnce(version(1))
    fireEvent.click(copies[24])
    expect(api.getAdvancedMapAnalyticsSnapshot).toHaveBeenLastCalledWith(id, 'v1')
    // Owner 10 Dec: under the map's title now, as a copy; not the version's name.
    await expectCopyOpened(router, 'Lungă (copy)')
  })
})
