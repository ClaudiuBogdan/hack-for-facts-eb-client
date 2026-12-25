import { createFileRoute } from '@tanstack/react-router'
import { buildLegislationSectionHead } from '@/features/legal/seo/legislation-section-seo'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

export type LegislationRouteLoaderData = {
  /** Server render only: `false` when an analytics read failed and the browser reads it. */
  readonly seeded?: boolean
  /** Server render only: an analytics read was refused with 503 (no layer published yet): render the panel. */
  readonly analyticsUnavailable?: boolean
}

/**
 * The hub's aggregate analytics answers (its figures, the Felul and issuers bands, the years chart:
 * `LEGAL_HUB_SERVER_READS`) are rendered on the server: the loader starts them together, fills the page's
 * queries from the reads kept in the server process (`legal-analytics-ssr.ts`), and the router hydrates them
 * into the browser's cache. The codes and the newest changes are filled the same way (`legal-hub-lists-ssr.ts`), so
 * that their acts are links in the HTML; the leading acts and the links between acts are read in the browser. A failed
 * server read is left out of the cache and the page reads it in the browser (`seeded: false`, for the aggregates). The
 * page is never stored by a shared cache (see `headers`). On a client-side navigation the loader starts the reads and
 * returns at once, so the page frame paints and the bands fill in; a read the cache already holds is not made again.
 * The feature's modules are imported inside the loader, so
 * this file (which every page's route tree carries) stays thin.
 */
export const Route = createFileRoute('/legislation/')({
  loader: async ({ context }): Promise<LegislationRouteLoaderData> => {
    const [{ LEGAL_HUB_SERVER_READS }, { legalAnalyticsQueryOptions }] = await Promise.all([
      import('@/features/legal/components/hub/legislation-hub-lib'),
      import('@/features/legal/hooks/use-legislation-analytics'),
    ])
    if (!shouldBlockLoaderForSsr()) {
      for (const [view, args] of LEGAL_HUB_SERVER_READS) {
        void context.queryClient.prefetchQuery(legalAnalyticsQueryOptions(view, args)).catch(() => undefined)
      }
      return {}
    }
    const [{ readLegalAnalyticsForSsr }, { readHubListsForSsr }, { bucharestToday }] = await Promise.all([
      import('@/features/legal/api/legal-analytics-ssr'),
      import('@/features/legal/api/legal-hub-lists-ssr'),
      import('@/features/legal/lib/legal-coverage'),
    ])
    const lists = readHubListsForSsr(bucharestToday())
    let seeded = true
    let analyticsUnavailable = false
    // The bands degrade on their own: a refused read (no layer published yet) is read in the browser.
    const results = await Promise.allSettled(
      LEGAL_HUB_SERVER_READS.map(([view, args]) =>
        context.queryClient.ensureQueryData({
          ...legalAnalyticsQueryOptions(view, args),
          queryFn: () => readLegalAnalyticsForSsr(view, args),
          retry: false,
        }),
      ),
    )
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') return
      seeded = false
      // a 503 (no layer published yet, or busy): the page says so calmly, on the server too
      if ((result.reason as { kind?: unknown } | null)?.kind === 'unavailable') analyticsUnavailable = true
      const read = LEGAL_HUB_SERVER_READS[index]
      // Not dehydrated as a failure: the browser's query reads it afresh.
      if (read) context.queryClient.removeQueries({ queryKey: legalAnalyticsQueryOptions(read[0], read[1]).queryKey, exact: true })
    })
    // Dated by their read: the browser takes a fresh one as it is and reads an older one again.
    for (const { queryKey, data, readAt } of await lists) context.queryClient.setQueryData(queryKey, data, { updatedAt: readAt })
    return { seeded, analyticsUnavailable }
  },
  // Never stored by a shared cache, on every path (root, 25 November 2026; CACHE-001): the page renders in the
  // reader's language from their cookie, and the CDN does not key on `Vary: Cookie`. The server's own memo of
  // the aggregate answers keeps the render fast.
  headers: () => ({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  head: ({ match }) => buildLegislationSectionHead({ section: 'hub', locale: match.context.locale, siteUrl: match.context.siteUrl, search: match.search as Record<string, unknown> }),
})
