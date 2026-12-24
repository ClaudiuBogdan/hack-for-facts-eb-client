import type { QueryClient } from '@tanstack/react-query'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import type { AdvancedMapAnalyticsMapDetail } from '@/features/advanced-map-analytics/api/schemas'
import { isPublicMapGone, pendingPublicMapPayload, publicMapQueryKey, startPublicMapRead } from '@/features/advanced-map-analytics/hooks/public-map-read'
import { buildPublicMapHead, publicMapHeadOf, type PublicMapHead } from '@/features/map-viewer/page/map-viewer-public-head'
import { mapViewerWarmViewOf, publicMapViewTypeOf, warmMapViewerCode, warmMapViewerGeometry } from '@/features/map-viewer/map/map-viewer-warmup'
import { MapViewerPublicPagePending } from '@/features/map-viewer/page/map-viewer-public-page-pending'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, readRequestOrigin, type RecordUnread } from '@/lib/ssr/page-response'

export type PublicMapRouteLoaderData = RecordUnread & {
  /** The request's origin, so the head's canonical is the same on the server and in the browser. */
  readonly requestSiteUrl: string | undefined
  /**
   * The map's title and plain-text description for the head (its canonical is the map's address on `requestSiteUrl`),
   * on the server and after a client navigation alike. Undefined only when the map could not be read (the page then
   * shows why).
   */
  readonly head: PublicMapHead | undefined
}

/**
 * The server renders the table's rows only for the Table view opened by the address, and only when the public read
 * carries every value (spec §12): then it reads the rows' names (never the shapes file into the page). Never throws:
 * without the names the rows load in the browser.
 */
async function prefetchServerTableNames(queryClient: QueryClient, publicMap: AdvancedMapAnalyticsMapDetail): Promise<void> {
  const [{ canServerRenderTableRows }, { mapViewerUatNamesQueryOptions }] = await Promise.all([
    import('@/features/map-viewer/model/use-map-viewer-data'),
    import('@/features/map-viewer/model/map-viewer-uat-names'),
  ])
  if (!canServerRenderTableRows(publicMap)) return
  await queryClient.ensureQueryData(mapViewerUatNamesQueryOptions(publicMap.lastSnapshot.config.mapViewType)).catch(() => undefined)
}

export const Route = createFileRoute('/maps/public/$mapId')({
  // No `validateSearch`: the page reads its keys with readers that never throw (`parseMapViewerPageSearch`), so a bad
  // value is a default, never a 500, and an old shared address is kept as it is (no redirect). The Analysis keys too:
  // an `aK` off the 0.5 steps is read as no choice, not rounded, so the k shown is one a link can hold.
  //
  // In the browser the loader waits for the map's answer only (not its decoding, whose code arrives with the page), so
  // the head names the map after a client navigation too. A slow answer shows the route's `pendingComponent` (the
  // router's 200 ms), not a dead click on the previous page.
  loader: async ({ context, params, preload, location }): Promise<PublicMapRouteLoaderData> => {
    const { queryClient } = context
    const publicId = params.mapId
    const requestSiteUrl = await Promise.resolve()
      .then(() => readRequestOrigin())
      .catch(() => undefined)

    if (!shouldBlockLoaderForSsr()) {
      // The viewer's own map chunk for the map view (never the editor's map), and later the shapes the asked view
      // reads, once the map's type is known: none of it for a view that does not draw it.
      const view = mapViewerWarmViewOf((location.search as Readonly<Record<string, unknown>>).view)
      const warming = warmMapViewerCode(view)
      // A map the API last answered 404 for is gone, whatever the cache still holds: no head of its own, no new read
      // (the page shows it unavailable).
      if (isPublicMapGone(queryClient.getQueryState(publicMapQueryKey(publicId))?.error)) return { requestSiteUrl, head: undefined }
      // The read starts at the click, not awaited, unless the page already has the map fresh: the response only. The
      // page's query takes it and decodes it with code that arrives with the page itself (the map's schemas stay out of
      // the route tree, which every page evaluates). Rejections surface through the page's own error state.
      startPublicMapRead(queryClient, publicId)
      // A hover's preload waits for the map's code: it then arrives inside the router's quiet preload
      // (src/lib/route-code-warmup.ts). A visit does not wait for it.
      if (preload) await warming
      const cached = queryClient.getQueryData(publicMapQueryKey(publicId))
      if (cached !== undefined) {
        warmMapViewerGeometry(queryClient, view, publicMapViewTypeOf(cached))
        return { requestSiteUrl, head: publicMapHeadOf(cached) }
      }
      // A failed read (an unknown map, the network) is the page's to show: the head keeps the root's.
      const answer = await pendingPublicMapPayload(publicId)?.catch(() => undefined)
      warmMapViewerGeometry(queryClient, view, publicMapViewTypeOf(answer))
      return { requestSiteUrl, head: publicMapHeadOf(answer) }
    }

    // The server reads and decodes the map before rendering it (its code is the server's own, never a chunk the
    // browser fetches), so the page's frame, title and description are in the HTML and hydrate with no new read. Past the
    // deadline of a company's page the frame goes out as a 503, and the page reads the map itself.
    const [{ advancedMapAnalyticsPublicMapQueryOptions }, { createEntityPageSsrDeadline, settleWithinDeadline }] = await Promise.all([
      import('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics'),
      import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline'),
    ])
    const outcome = await settleWithinDeadline(
      queryClient.ensureQueryData({
        ...advancedMapAnalyticsPublicMapQueryOptions(publicId),
        // One retry, as every query, but none for a map the API says it lacks: that answer would come after the deadline.
        retry: (failures, error) => failures < 1 && !isApiNotFound(error),
      }),
      createEntityPageSsrDeadline(),
    ).catch((error: unknown) => {
      // The API answers 404 alike for an unknown id and for a map that is not public: the page answers 404 too. Any
      // other failure stays an error.
      if (isApiNotFound(error)) throw notFound()
      throw error
    })
    if (outcome.status === 'timed-out') {
      // Dropped, not left pending: the browser would adopt the server's promise instead of reading.
      const { abandonServerQuery } = await import('@/features/entities/page-core/bootstrap/entity-page-bootstrap')
      await abandonServerQuery(queryClient, publicMapQueryKey(publicId))
      return { requestSiteUrl, head: undefined, ...(await markRecordUnread()) }
    }
    const publicMap = outcome.value
    // The Table's rows and the Analysis report's lists name places: both views opened by the address read the names.
    const view = (location.search as Readonly<Record<string, unknown>>).view
    if (view === 'table' || view === 'analysis') await prefetchServerTableNames(queryClient, publicMap)
    return { requestSiteUrl, head: publicMapHeadOf(publicMap) }
  },
  // Here, not in the lazy part: the router arms the pending timer from these options, before the lazy part arrives.
  pendingComponent: MapViewerPublicPagePending,
  head: ({ match, params }) => {
    // A not-found match, and a client navigation to a map not read yet, keep the root's head.
    const head = match.loaderData?.head
    if (!head) return {}
    const locale = match.context.locale
    return buildPublicMapHead({
      head,
      siteUrl: match.loaderData?.requestSiteUrl ?? getSiteUrl(),
      publicId: params.mapId,
      locale,
      // In the request's own language: the shared Lingui instance may hold another request's.
      translator: translatorFor(locale, match.pathname),
    })
  },
})

/** Read by shape: the API's error class lives with the map's code, outside the route tree. */
function isApiNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404
}
