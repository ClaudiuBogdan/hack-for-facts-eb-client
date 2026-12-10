import type { ReactNode } from 'react'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import type { AdvancedMapAnalyticsMapSummary } from '@/features/advanced-map-analytics/api/schemas'
import { validateMapsHubSearch } from '../navigation/maps-search'
import { MapsHubPage } from './maps-hub-page'

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: true }))
vi.mock('@/lib/auth', () => ({
  useAuth: () => auth,
  useOptionalUser: () => (auth.isSignedIn ? { id: 'u1' } : null),
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}))

const api = vi.hoisted(() => ({ listAdvancedMapAnalyticsMaps: vi.fn() }))
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listAdvancedMapAnalyticsMaps: api.listAdvancedMapAnalyticsMaps,
}))

vi.mock('sonner', () => ({
  toast: Object.assign(
    vi.fn(() => 1),
    { error: vi.fn(), dismiss: vi.fn() },
  ),
}))

const summary = (id: string, title: string): AdvancedMapAnalyticsMapSummary => ({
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

function open(initial: string) {
  const root = createRootRoute({ component: Outlet })
  const stub = (path: string) => createRoute({ getParentRoute: () => root, path, component: () => null })
  const hub = createRoute({ getParentRoute: () => root, path: 'maps/editor', validateSearch: validateMapsHubSearch, component: () => <MapsHubPage tab="maps" /> })
  const router = createRouter({
    routeTree: root.addChildren([hub, stub('maps/editor/new'), stub('maps/editor/$mapId'), stub('maps/datasets'), stub('maps/public/$mapId'), stub('map')]),
    history: createMemoryHistory({ initialEntries: [initial] }),
  })
  render(<RouterProvider router={router} />, { queryClient: createTestQueryClient() })
  return router
}

beforeEach(() => {
  auth.isLoaded = true
  auth.isSignedIn = true
  api.listAdvancedMapAnalyticsMaps.mockResolvedValue([summary('m1', 'Șomaj'), summary('m2', 'Sate')])
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('MapsHubPage', () => {
  it('the head is the switch: active tab in the H1, the other a link, both with lang', async () => {
    open('/maps/editor?lang=en')
    const heading = await screen.findByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Maps')
    const maps = within(heading).getByRole('link', { name: /Maps/ })
    expect(maps).toHaveAttribute('aria-current', 'page')
    expect(maps).toHaveAttribute('href', '/maps/editor?lang=en')
    const series = screen.getByRole('link', { name: /Data series/ })
    expect(series).toHaveAttribute('href', '/maps/datasets?lang=en')
    expect(series).not.toHaveAttribute('aria-current')
    // A short page still puts the site footer below the fold.
    expect(heading.closest('.pb-16')).toHaveClass('min-h-dvh')
  })

  it('counts the maps beside the tab once the list has answered', async () => {
    open('/maps/editor?lang=en')
    await screen.findByRole('link', { name: 'Sate' })
    expect(screen.getByRole('link', { name: /Maps/ })).toHaveTextContent('Maps2')
  })

  it('offers „Hartă nouă” as a link that creates the map, with lang', async () => {
    open('/maps/editor?lang=en')
    expect(await screen.findByRole('link', { name: 'New map' })).toHaveAttribute('href', '/maps/editor/new?lang=en')
  })

  it('loading shows the dot loader under a working head', async () => {
    api.listAdvancedMapAnalyticsMaps.mockReturnValue(new Promise(() => undefined))
    open('/maps/editor?lang=en')
    expect(await screen.findByRole('status')).toHaveTextContent('Loading maps')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Maps')
    expect(screen.getByRole('link', { name: /Data series/ })).toHaveAttribute('href', '/maps/datasets?lang=en')
  })

  it('a signed-out reader gets the sign-in scene', async () => {
    auth.isSignedIn = false
    open('/maps/editor?lang=en')
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in to make your own maps' })).toBeInTheDocument()
    expect(api.listAdvancedMapAnalyticsMaps).not.toHaveBeenCalled()
  })

  it('a failed list says so in words, never the raw error, and offers to try again', async () => {
    api.listAdvancedMapAnalyticsMaps.mockRejectedValue(new Error('Failed to fetch'))
    open('/maps/editor?lang=en')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't load your maps.")
    expect(alert).not.toHaveTextContent('Failed to fetch')
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
