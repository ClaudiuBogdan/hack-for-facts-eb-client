import type { ReactNode } from 'react'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, fireEvent, render, screen, within } from '@/test/test-utils'
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas'
import { InUseDialog } from './in-use-dialog'

const api = vi.hoisted(() => ({ listAdvancedMapAnalyticsMaps: vi.fn() }))
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ...api,
}))

const map = (id: string, title: string): AdvancedMapAnalyticsMapSummary => ({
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

function open(dialog: ReactNode) {
  const root = createRootRoute({ component: Outlet })
  const page = createRoute({ getParentRoute: () => root, path: 'maps/datasets', component: () => <><p>the page</p>{dialog}</> })
  const editor = createRoute({ getParentRoute: () => root, path: 'maps/editor/$mapId', component: () => <p>at the map</p> })
  const router = createRouter({ routeTree: root.addChildren([page, editor]), history: createMemoryHistory({ initialEntries: ['/maps/datasets?lang=en'] }) })
  render(<RouterProvider router={router} />, { queryClient: createTestQueryClient() })
  return router
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('InUseDialog', () => {
  it('lists the author’s own maps as links with lang, and the rest as one count line', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([map('m1', 'Harta mea'), map('m2', 'Alta')])
    const onClose = vi.fn()
    open(<InUseDialog userId="u1" series={{ id: 'd1', title: 'Sate' }} mapIds={['m1', 'm9', 'm8']} onClose={onClose} />)
    const dialog = await screen.findByRole('dialog', { name: 'The series is used in 3 maps' })
    expect(dialog).toHaveTextContent("“Sate” can't be deleted while a map uses it, in its current version or in an older one.")
    const link = await within(dialog).findByRole('link', { name: /Harta mea/ })
    expect(link).toHaveAttribute('href', '/maps/editor/m1?lang=en')
    expect(dialog).toHaveTextContent('and in 2 maps of other people')
    expect(within(dialog).queryByText(/m9|m8/)).toBeNull()
    expect(within(dialog).queryByRole('link', { name: /Alta/ })).toBeNull()

    fireEvent.click(link)
    expect(onClose).toHaveBeenCalled()
  })

  it('while the maps list loads, says the count only', async () => {
    api.listAdvancedMapAnalyticsMaps.mockReturnValue(new Promise(() => undefined))
    open(<InUseDialog userId="u1" series={{ id: 'd1', title: 'Sate' }} mapIds={['m1']} onClose={() => undefined} />)
    const dialog = await screen.findByRole('dialog', { name: 'The series is used in 1 map' })
    expect(within(dialog).queryByRole('link')).toBeNull()
    expect(dialog).not.toHaveTextContent('other people')
  })

  it('with no map named, the sentence without a list', async () => {
    api.listAdvancedMapAnalyticsMaps.mockResolvedValue([map('m1', 'Harta mea')])
    open(<InUseDialog userId="u1" series={{ id: 'd1', title: 'Sate' }} mapIds={[]} onClose={() => undefined} />)
    const dialog = await screen.findByRole('dialog', { name: 'The series is in use' })
    expect(dialog).toHaveTextContent("“Sate” can't be deleted")
    expect(within(dialog).queryByRole('list')).toBeNull()
    expect(dialog).not.toHaveTextContent('other people')
  })

  it('closed, it reads nothing', async () => {
    open(<InUseDialog userId="u1" series={null} mapIds={[]} onClose={() => undefined} />)
    await screen.findByText('the page')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.listAdvancedMapAnalyticsMaps).not.toHaveBeenCalled()
  })
})
