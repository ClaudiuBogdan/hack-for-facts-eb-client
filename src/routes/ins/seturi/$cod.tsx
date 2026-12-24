import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { DetailPagePending } from '@/features/statistics/components/detail/detail-page-pending'
import type { ResolvedDatasetSeries } from '@/features/statistics/lib/detail-series-resolution'
import { datasetDisplayName } from '@/features/statistics/lib/dataset-names'
import { insPageMeta } from '@/features/statistics/lib/ins-head'
import { insDatasetShareImageUrl, insSourceUpdate } from '@/features/statistics/lib/ins-share-address'
import { publishedTextExcerpt } from '@/features/statistics/lib/published-text'
import { isAbortError, isGraphQLTimeout } from '@/lib/graphql/graphql-client'
import { createNoStoreHeaders, createPublicPageCacheHeaders } from '@/lib/http-cache'
import { createLogger } from '@/lib/logger'
import { insTempoDatasetUrl } from '@/features/statistics/lib/ins-tempo'
import { siteOrganizationId } from '@/lib/site-organization'
import { buildRouteHead, localizedPageUrl } from '@/lib/page-head'
import { shareImageLang } from '@/lib/share-image-version'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, readRequestOrigin, type RecordUnread } from '@/lib/ssr/page-response'
import type { InsDatasetDetails } from '@/schemas/ins'
import { parseStatisticsDatasetDetailSearch } from '@/schemas/statistics-search'
import type { StatisticsDatasetTier0 } from '@/schemas/statistics'

// Fixed pilot. Other matrices remain controls until the search review.
const DATASET_PILOT = new Set(['POP107D', 'POP105A', 'FOM106G', 'SOM103B', 'LOC101B'])

const logger = createLogger('ins-dataset-route')

/**
 * A read the loader could not complete. The caller's own abort — a
 * navigation that superseded this one — travels on for the router to
 * handle; a read past its deadline was already logged by the client.
 */
function loaderFailure(error: unknown, code: string, stage: 'tier0' | 'series'): void {
  if (isAbortError(error)) throw error
  if (!isGraphQLTimeout(error)) logger.error('Dataset detail loader failed', { code, stage, error })
}

export type StatisticsDatasetDetailLoaderData = RecordUnread & {
  /** Present on the server render only; the page's own query supplies it in the browser. */
  readonly tier0?: StatisticsDatasetTier0
  /** Present on the server render of a dataset with data; absent for a catalog-only one. */
  readonly series?: ResolvedDatasetSeries
  /**
   * On a client-side navigation, the dataset as an earlier read of it holds
   * it — for the document head alone, never as a seed: a scope change
   * re-runs the loader, and the head would otherwise fall back to its
   * placeholder title on a page that already knows its name.
   */
  readonly headDataset?: InsDatasetDetails
  readonly scopeKey: string
  readonly siteUrl?: string
  /** A read threw: the page renders its retry, and that render is not cached. */
  readonly failed: boolean
}

/**
 * Awaited on the SSR path only, so crawlers and shared caches get a document
 * that already shows the series. In the browser the same await kept the
 * previous page on screen with nothing moving for every scope change; the
 * client path starts the reads under the page's own keys and returns at
 * once, and the page's queries draw their skeletons and retries.
 */
export const Route = createFileRoute('/ins/seturi/$cod')({
  validateSearch: parseStatisticsDatasetDetailSearch,
  // Shown while the page's code downloads on a client-side navigation (the
  // loader returns at once there); here, not in the lazy file, so the router
  // holds it before the download starts.
  pendingComponent: DetailPagePending,
  // Canonical uppercase codes: the API resolves either case, and one URL per
  // dataset beats two cache entries. The selection travels with it — a
  // redirect without `search` lands on the empty one.
  beforeLoad: ({ params, search }) => {
    const canonical = params.cod.trim().toUpperCase()
    if (params.cod !== canonical) {
      throw redirect({
        to: '/ins/seturi/$cod',
        params: { cod: canonical },
        search,
        replace: true,
      })
    }
  },
  // frecventa is DELIBERATELY absent: cadence switches are a client-side view
  // over the fetched series and must not re-run the loader.
  loaderDeps: ({ search }) => ({
    teritoriu: search.teritoriu,
    clasificari: search.clasificari,
    unitate: search.unitate,
  }),
  loader: async ({
    context,
    params,
    deps,
    abortController,
  }): Promise<StatisticsDatasetDetailLoaderData> => {
    // Imported here, not at the top: the route tree must not carry the feature's API (docs/route-contracts.md).
    const [
      { fetchDatasetTier0 },
      { datasetTier0Reads, prefetchDatasetDetail },
      { detailScopeKey },
      { getDatasetDataStatus },
      { resolveDatasetSeries },
      { detailBootstrapEntity },
      { insLoaderSignal },
    ] = await Promise.all([
      import('@/features/statistics/api/dataset-detail-api'),
      import('@/features/statistics/hooks/use-dataset-detail'),
      import('@/features/statistics/lib/dataset-selection'),
      import('@/features/statistics/lib/dataset-status'),
      import('@/features/statistics/lib/detail-series-resolution'),
      import('@/features/statistics/lib/source-selection'),
      import('@/features/statistics/lib/ssr-deadline'),
    ])
    // The same canonical form as the redirect above, for a loader run it did not precede.
    const code = params.cod.trim().toUpperCase()
    const scopeKey = detailScopeKey(deps)
    const siteUrl = await readRequestOrigin()

    if (!shouldBlockLoaderForSsr()) {
      // Not awaited, and not reported: the page's queries own the verdict.
      void prefetchDatasetDetail(context.queryClient, { code, search: deps }).catch(
        () => undefined,
      )
      const known = datasetTier0Reads(context.queryClient, code).find((read) => read.dataset)?.dataset
      return { scopeKey, siteUrl, failed: false, ...(known ? { headDataset: known } : {}) }
    }

    // Fetched directly, not through the query client: seeding the server
    // cache dehydrates the server's `dataUpdatedAt`, which would make every
    // CDN hit refetch on mount. One deadline for the reads; past it the page
    // serves its retry, uncached, and the browser reads without one.
    const signal = insLoaderSignal(abortController.signal)

    let tier0: StatisticsDatasetTier0
    try {
      tier0 = await fetchDatasetTier0({ code, entity: detailBootstrapEntity(deps), signal })
    } catch (error) {
      loaderFailure(error, code, 'tier0')
      return { scopeKey, failed: true, ...(await markRecordUnread()) }
    }

    if (!tier0.dataset) throw notFound()
    if (getDatasetDataStatus(tier0.dataset) === 'catalog-only') {
      return { tier0, scopeKey, siteUrl, failed: false }
    }

    try {
      const series = await resolveDatasetSeries({
        code,
        search: deps,
        dataset: tier0.dataset,
        latest: tier0.latest,
        signal,
      })
      // A matrix whose published structure fails the source layout is not a
      // bad address; the server hears about it here, where the read is.
      if (series.issues.includes('descriptor'))
        logger.warn('INS dataset fails the source layout schema', { code })
      return { tier0, series, scopeKey, siteUrl, failed: false }
    } catch (error) {
      loaderFailure(error, code, 'series')
      return { tier0, scopeKey, siteUrl, failed: true }
    }
  },
  // A render after a failed read, or one with nothing to show for the
  // address, is served once; the next request reads again — as on the hub.
  headers: ({ loaderData }) =>
    !loaderData ||
    loaderData.failed ||
    loaderData.tier0 === undefined ||
    (loaderData.series !== undefined && loaderData.series.series === null)
      ? createNoStoreHeaders()
      : createPublicPageCacheHeaders({
          sharedMaxAgeSeconds: 600,
          staleWhileRevalidateSeconds: 3600,
          // The document is rendered in the language the locale cookie names.
          vary: ['Accept-Encoding', 'Cookie'],
        }),
  head: ({ loaderData, match }) => {
    const data = loaderData as StatisticsDatasetDetailLoaderData | undefined
    if (!data || data.recordUnread) return {}
    const dataset = data.tier0?.dataset ?? data.headDataset
    if (!dataset) {
      // Reached on a client-side navigation, where the dataset is still in
      // flight — a placeholder, not "not found"; the page corrects the tab
      // title once its query lands. The server path always has the dataset.
      return { meta: insPageMeta({ title: `${t`Set de date INS`} — Transparenta.eu` }) }
    }
    // The reader's language, the other one as the fallback — as the page's
    // header and definition read. The request's own locale, from the root's
    // context: the shared Lingui instance may hold another request's by the
    // time a head that waited on its loader runs. Words only: TEMPO ships
    // anchors inside a few definitions, and a description cut mid-tag is
    // markup in a snippet.
    const locale = match.context.locale
    const english = locale.toLowerCase().startsWith('en')
    const definition = (english ? dataset.definition_en : null) || dataset.definition_ro
    const name = datasetDisplayName(
      { code: dataset.code, nameRo: dataset.name_ro ?? null, nameEn: dataset.name_en ?? null },
      locale,
    )
    const description =
      (definition ? publishedTextExcerpt(definition) : '') ||
      t`Serie de date INS Tempo cu valori pe teritorii și perioade.`
    const title = `${name} (${dataset.code}) — Transparenta.eu`
    // The page's own share image, only where the server read the set (spec 2026-12-06): a failed read keeps the
    // generic one, as does an address whose view the image would refuse.
    const imageUrl =
      data.tier0?.dataset && !data.failed && data.siteUrl
        ? insDatasetShareImageUrl({
            siteUrl: data.siteUrl,
            code: dataset.code,
            search: match.search,
            lang: shareImageLang(match.search),
            updated: insSourceUpdate(dataset.metadata?.source_last_update),
          })
        : null
    const meta = insPageMeta({ title, description, ...(imageUrl ? { image: { url: imageUrl, alt: title } } : {}) })
    const hasSelection = Object.values(parseStatisticsDatasetDetailSearch(match.search)).some(
      (value) => value !== undefined,
    )
    // A set whose series failed is still this set: it keeps its place in the index, and the render is served once.
    if (hasSelection) return { meta: [...meta, { name: 'robots', content: 'noindex,follow' }] }
    // Said outright: the Markdown twin is indexable only when its head says so (markdown-response.ts), as /ngos does.
    const indexed = [...meta, { name: 'robots', content: 'index,follow' }]
    if (!data.siteUrl) return { meta: indexed }
    const path = `/ins/seturi/${encodeURIComponent(dataset.code.toUpperCase())}`
    const href = localizedPageUrl({ siteUrl: data.siteUrl, path, locale })
    const code = dataset.code.toUpperCase()
    if (!DATASET_PILOT.has(code) || !dataset.name_ro?.trim() || !dataset.name_en?.trim()) {
      return { meta: indexed, links: [{ rel: 'canonical', href }] }
    }
    const updated = insSourceUpdate(dataset.metadata?.source_last_update)
    const { links, scripts } = buildRouteHead({
      siteUrl: data.siteUrl,
      path,
      locale,
      title,
      description,
      indexable: true,
      jsonLd: [{
        '@context': 'https://schema.org',
        '@type': 'Dataset',
        identifier: code,
        name,
        description,
        url: href,
        inLanguage: locale,
        creator: { '@type': 'Organization', name: 'Institutul Național de Statistică', url: 'https://insse.ro/' },
        publisher: { '@id': siteOrganizationId() },
        isBasedOn: insTempoDatasetUrl(code, locale),
        ...(updated ? { dateModified: updated } : {}),
      }],
    })
    return { meta: indexed, links, scripts }
  },
})
