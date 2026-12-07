import { useCallback } from 'react'
import { createLazyFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { MapViewerPublicPage } from '@/features/map-viewer/page/map-viewer-public-page'
import { MapAnalyticsPublicMapUnavailable } from '@/features/map-viewer/page/map-viewer-public-unavailable'

/**
 * The public map page on the viewer (public map viewer, phase 1, Task 9). The old page (`MapAnalyticsPublicPage`) stays
 * in the code, no longer routed, until phase 5.
 */
export const Route = createLazyFileRoute('/maps/public/$mapId')({
  component: PublicMapRouteComponent,
  notFoundComponent: PublicMapRouteNotFound,
})

/** The server path's `notFound()`, in the page's own frame. */
function PublicMapRouteNotFound() {
  return <MapAnalyticsPublicMapUnavailable isNotFound />
}

export function PublicMapRouteComponent() {
  const { mapId: publicId } = Route.useParams()
  const search = Route.useSearch() as Readonly<Record<string, unknown>>
  const navigate = useNavigate({ from: '/maps/public/$mapId' })
  const router = useRouter()
  const { head } = Route.useLoaderData()

  // Every change of the page's state replaces the address (no history entry per click) and keeps the scroll.
  const onSearchChange = useCallback(
    (update: (previous: Readonly<Record<string, unknown>>) => Record<string, unknown>) => {
      void navigate({ search: update as never, replace: true, resetScroll: false })
    },
    [navigate],
  )

  // A map unpublished since its head was made (a refetch answered 404): the loader runs again and drops the map's head.
  const onUnavailable = useCallback(() => {
    if (head) void router.invalidate()
  }, [head, router])

  return <MapViewerPublicPage publicId={publicId} search={search} onSearchChange={onSearchChange} onUnavailable={onUnavailable} />
}
