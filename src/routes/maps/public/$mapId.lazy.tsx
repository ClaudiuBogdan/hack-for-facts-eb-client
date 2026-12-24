import { useCallback, useRef } from 'react'
import { createLazyFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { MapViewerPublicPage } from '@/features/map-viewer/page/map-viewer-public-page'
import { MapViewerPublicPagePending } from '@/features/map-viewer/page/map-viewer-public-page-pending'
import { MapAnalyticsPublicMapUnavailable } from '@/features/map-viewer/page/map-viewer-public-unavailable'
import { useReadUnreadRecord } from '@/lib/ssr/use-unread-record'

/** The public map page on the viewer (public map viewer, phase 1, Task 9). */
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
  const loaderData = Route.useLoaderData()
  const { head } = loaderData
  useReadUnreadRecord(loaderData)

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

  // A map shown with no head of its own (the loader saw a cached 404 or a failed read; the page's query read it since):
  // the loader runs again, now from the read, so the title, the description and the canonical come back (Astra r2 3).
  // Once per map: a loader that still makes no head does not loop.
  const recovered = useRef<string | null>(null)
  const onAvailable = useCallback(() => {
    if (head || recovered.current === publicId) return
    recovered.current = publicId
    void router.invalidate()
  }, [head, publicId, router])

  // The server could not wait for the map: its frame, as on a navigation, until the browser has read it.
  if (loaderData.recordUnread) return <MapViewerPublicPagePending />
  return <MapViewerPublicPage publicId={publicId} search={search} onSearchChange={onSearchChange} onUnavailable={onUnavailable} onAvailable={onAvailable} />
}
