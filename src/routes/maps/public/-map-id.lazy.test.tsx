import { render, screen } from '@testing-library/react'
import type { ComponentType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const navigateMock = vi.fn()
const pagePropsSpy = vi.fn()

let mockedSearch: Record<string, unknown> = {}
let mockedLoaderData: { head?: unknown; recordUnread?: true } = {}
const invalidateMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  createLazyFileRoute: () => (options: Record<string, unknown>) => ({
    options,
    useParams: () => ({ mapId: '73dyMJXG1FLg' }),
    useSearch: () => mockedSearch,
    useLoaderData: () => mockedLoaderData,
  }),
  useNavigate: () => navigateMock,
  useRouter: () => ({ invalidate: invalidateMock }),
}))

vi.mock('@/features/map-viewer/page/map-viewer-public-page', () => ({
  MapViewerPublicPage: (props: unknown) => {
    pagePropsSpy(props)
    return <div data-testid="map-viewer-public-page" />
  },
}))

vi.mock('@/features/map-viewer/page/map-viewer-public-unavailable', () => ({
  MapAnalyticsPublicMapUnavailable: ({ isNotFound }: Readonly<{ isNotFound: boolean }>) => <div>{isNotFound ? 'Unavailable: not found' : 'Unavailable: failed'}</div>,
}))

type PageProps = { publicId: string; search: Record<string, unknown>; onSearchChange: (update: (previous: Record<string, unknown>) => Record<string, unknown>) => void }

describe('public map route not-found', () => {
  it('answers the server path’s not-found with the public map unavailable card', async () => {
    const { Route } = await import('./$mapId.lazy')
    const { options } = Route as unknown as { options: { notFoundComponent?: ComponentType } }
    const NotFoundComponent = options.notFoundComponent!
    render(<NotFoundComponent />)
    expect(screen.getByText('Unavailable: not found')).toBeInTheDocument()
  })
})

describe('PublicMapRouteComponent', () => {
  beforeEach(() => {
    mockedSearch = {}
    navigateMock.mockReset()
    pagePropsSpy.mockReset()
    invalidateMock.mockReset()
    mockedLoaderData = {}
  })

  it('holds the page’s frame and reads the map after a server render that could not wait for it, never an untitled map', async () => {
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    mockedLoaderData = { head: undefined, recordUnread: true }
    render(<PublicMapRouteComponent />)
    expect(screen.getByRole('status', { name: 'Loading…' })).toBeInTheDocument()
    expect(pagePropsSpy).not.toHaveBeenCalled()
    expect(invalidateMock).toHaveBeenCalledExactlyOnceWith({ sync: true })
  })

  it("reloads the route's head when a map named by it turns out unavailable, and only then (Astra 1)", async () => {
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    mockedLoaderData = { head: { title: 'Map', description: '' } }
    const { unmount } = render(<PublicMapRouteComponent />)
    ;(pagePropsSpy.mock.calls[0]?.[0] as { onUnavailable: () => void }).onUnavailable()
    expect(invalidateMock).toHaveBeenCalledTimes(1)
    unmount()
    pagePropsSpy.mockReset()
    mockedLoaderData = { head: undefined }
    render(<PublicMapRouteComponent />)
    ;(pagePropsSpy.mock.calls[0]?.[0] as { onUnavailable: () => void }).onUnavailable()
    expect(invalidateMock).toHaveBeenCalledTimes(1)
  })

  it("makes the route's head again when the map is shown after the loader made none (a republished map, Astra r2 3), once", async () => {
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    mockedLoaderData = { head: undefined }
    render(<PublicMapRouteComponent />)
    const { onAvailable } = pagePropsSpy.mock.calls[0]?.[0] as { onAvailable: () => void }
    onAvailable()
    expect(invalidateMock).toHaveBeenCalledTimes(1)
    // A loader that still makes no head does not loop.
    onAvailable()
    expect(invalidateMock).toHaveBeenCalledTimes(1)
  })

  it('leaves a head the loader made as it is when the map is shown', async () => {
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    mockedLoaderData = { head: { title: 'Map', description: '' } }
    render(<PublicMapRouteComponent />)
    ;(pagePropsSpy.mock.calls[0]?.[0] as { onAvailable: () => void }).onAvailable()
    expect(invalidateMock).not.toHaveBeenCalled()
  })

  it('renders the viewer’s page with the map id and the address’s search, as it is', async () => {
    mockedSearch = { selectedSiruta: 179132, view: 'table', lang: 'en' }
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    render(<PublicMapRouteComponent />)
    expect(screen.getByTestId('map-viewer-public-page')).toBeInTheDocument()
    expect(pagePropsSpy).toHaveBeenCalledWith(expect.objectContaining({ publicId: '73dyMJXG1FLg', search: mockedSearch }))
  })

  it('writes the page’s changes into the address in place, keeping the scroll and every other key', async () => {
    const { PublicMapRouteComponent } = await import('./$mapId.lazy')
    render(<PublicMapRouteComponent />)
    const { onSearchChange } = pagePropsSpy.mock.calls[0]?.[0] as PageProps
    onSearchChange((previous) => ({ ...previous, view: 'analysis' }))
    const call = navigateMock.mock.calls[0]?.[0] as { replace: boolean; resetScroll: boolean; search: (previous: Record<string, unknown>) => Record<string, unknown> }
    expect(call.replace).toBe(true)
    expect(call.resetScroll).toBe(false)
    expect(call.search({ lang: 'en', selectedSiruta: '1001' })).toEqual({ lang: 'en', selectedSiruta: '1001', view: 'analysis' })
  })
})
