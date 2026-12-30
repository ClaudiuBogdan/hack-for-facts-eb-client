import { createFileRoute, notFound } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { comparisonPlaceName, placeNameInTitle } from '@/features/statistics/lib/comparison-format'
import { insPageMeta } from '@/features/statistics/lib/ins-head'
import { isAbortError, isGraphQLTimeout } from '@/lib/graphql/graphql-client'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { createLogger } from '@/lib/logger'
import { buildRouteHead } from '@/lib/page-head'
import { SHARE_IMAGE_VERSIONS, shareImageLang } from '@/lib/share-image-version'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import { parseStatisticsTerritoryHubSearch } from '@/schemas/statistics-search'
import type { StatisticsTerritoryHubResult } from '@/schemas/statistics'

const logger = createLogger('ins-territory-route')

const SIRUTA_SHAPE = /^\d{1,6}$/

export type StatisticsTerritoryLoaderData = RecordUnread & {
  /** Present on the server render only; the page's own query supplies it in the browser. */
  readonly hub?: StatisticsTerritoryHubResult
  /** The read threw: the page renders its retry, and that render is not cached. */
  readonly failed: boolean
}

/**
 * Awaited on the SSR path only, so a shared link previews as the place and
 * a crawler indexes its figures rather than a skeleton; an unknown or
 * malformed SIRUTA is a 404, not a cached 200. In the browser the read is
 * started under the page's own key and the page draws its skeleton.
 */
export const Route = createFileRoute('/ins/teritorii/$siruta')({
  validateSearch: parseStatisticsTerritoryHubSearch,
  loader: async ({ context, params, abortController }): Promise<StatisticsTerritoryLoaderData> => {
    const siruta = params.siruta.trim()
    if (!shouldBlockLoaderForSsr()) {
      if (SIRUTA_SHAPE.test(siruta)) {
        // Imported here, not at the top: the route tree must not carry the feature's API (docs/route-contracts.md).
        const { prefetchStatisticsTerritoryHub } = await import('@/features/statistics/hooks/use-statistics')
        void prefetchStatisticsTerritoryHub(context.queryClient, siruta).catch(() => undefined)
      }
      return { failed: false }
    }
    // A malformed code never costs a request, on either side.
    if (!SIRUTA_SHAPE.test(siruta)) throw notFound()

    // Fetched directly, not through the query client: seeding the server
    // cache dehydrates the server's `dataUpdatedAt`, which would make every
    // CDN hit refetch on mount.
    const [{ fetchStatisticsTerritoryHub }, { insLoaderSignal }] = await Promise.all([
      import('@/features/statistics/api/statistics-api'),
      import('@/features/statistics/lib/ssr-deadline'),
    ])
    let hub: StatisticsTerritoryHubResult | null
    try {
      hub = await fetchStatisticsTerritoryHub(siruta, insLoaderSignal(abortController.signal))
    } catch (error) {
      if (isAbortError(error)) throw error
      if (!isGraphQLTimeout(error)) logger.error('Territory loader failed', { siruta, error })
      return { failed: true, ...(await markRecordUnread()) }
    }
    if (hub === null) throw notFound()
    return { hub, failed: false }
  },
  // A render after a failed read is served once, and the next request reads
  // again — as on the hub.
  headers: ({ loaderData }) =>
    // The county and national references are part of the page: a render
    // without them is a failed read too, not one to serve for ten minutes.
    !loaderData || loaderData.failed || loaderData.hub === undefined || loaderData.hub.benchmarksUnavailable
      ? createNoStoreHeaders()
      : createPublicPageCacheHeaders({
          sharedMaxAgeSeconds: 600,
          staleWhileRevalidateSeconds: 3600,
          // The document is rendered in the language the locale cookie names.
          vary: ['Accept-Encoding', 'Cookie'],
        }),
  head: ({ loaderData, match }) => {
    const data = loaderData as StatisticsTerritoryLoaderData | undefined
    if (!data || data.recordUnread) return {}
    const { hub } = data
    if (!hub?.identity.name) {
      // A client-side navigation, where the place is still in flight — a
      // placeholder the page corrects once its query lands.
      return { meta: insPageMeta({ title: `${t`Statistici teritoriu`} — Transparenta.eu` }) }
    }
    const place = comparisonPlaceName(hub.identity.name)
    const where = hub.identity.countyName ? `${place.name}, ${hub.identity.countyName}` : place.name
    const siteUrl = match.context.siteUrl ?? getSiteUrl()
    const path = `/ins/teritorii/${encodeURIComponent(hub.identity.siruta)}`
    const title = `${placeNameInTitle(hub.identity.name, hub.identity.countyName)} · ${t`Statistici INS`} — Transparenta.eu`
    const latest = parseStatisticsTerritoryHubSearch(match.search).period === undefined
    const lang = shareImageLang(match.search)
    return buildRouteHead({
      siteUrl,
      path,
      locale: match.context.locale,
      // Without the county's and the country's references it is still this place: only a period leaves the index.
      indexable: latest,
      title,
      description: t`Indicatorii INS Tempo pentru ${where}: populație, salariați, șomaj, locuințe și seriile lor istorice, lângă județ și țară.`,
      // The place's share card tells its latest figures: a page about a period keeps the section's.
      ...(latest ? { image: { url: `${siteUrl}${path}/share-image.png?${lang ? `lang=${lang}&` : ''}iv=${SHARE_IMAGE_VERSIONS['ins-place']}`, alt: title, width: 1200, height: 630 } } : {}),
      breadcrumb: { above: [{ name: t`Statistici INS`, path: '/ins' }], name: place.name },
    })
  },
})
