import { createFileRoute } from '@tanstack/react-router'
import { buildLegislationSectionHead } from '@/features/legal/seo/legislation-section-seo'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import type { LegalAnalyticsArgs } from '@/schemas/legal-analytics'

type SsrRead = readonly ['head' | 'summary' | 'breakdown' | 'series' | 'grid', LegalAnalyticsArgs]

export type LegislationAnalyticsRouteLoaderData = {
  /** Server render only: `false` when an aggregate read failed (or no layer is published) and the browser reads it. */
  readonly seeded?: boolean
  /** Server render only: an analytics read was refused with 503 (no layer published yet): render the panel. */
  readonly analyticsUnavailable?: boolean
}

/**
 * The analysis page renders its question's aggregate answers on the server: the head, the summary, the chart the
 * question's tab asks for (a ranking's breakdown, a series or a grid at the level chosen, `chartRead`; none on the
 * links and acts tabs) and the years band's series (`yearsRead`: every year, the period aside), all started together
 * and read from the analytics memo kept in the server process (`legal-analytics-ssr.ts`), then hydrated into the
 * browser's cache. A read the chart and the band share is one query, read once. The views that name acts (the
 * links, the acts list) are read in the browser (the API serves them `no-store`). A failed or refused read (503
 * before the first layer is published) is left out of the cache and the page reads it in the browser (`seeded: false`).
 * The page is never stored by a shared cache (see `headers`). The feature's modules are imported inside the
 * loader, so this file (which every page's route tree carries) stays thin.
 */
export const Route = createFileRoute('/legislation/analytics')({
  loaderDeps: ({ search }) => ({ search: search as Record<string, unknown> }),
  loader: async ({ context, deps }): Promise<LegislationAnalyticsRouteLoaderData> => {
    const [{ legalAnalyticsQueryOptions }, question] = await Promise.all([
      import('@/features/legal/hooks/use-legislation-analytics'),
      import('@/features/legal/lib/analytics-question'),
    ])
    const q = question.readQuestion(deps.search)
    const base = question.filterArgs(q)
    const reads: SsrRead[] = [
      ['head', {}],
      ['summary', base],
    ]
    const chart = question.chartRead(q)
    if (chart) reads.push(chart)
    reads.push(question.yearsRead(q))
    if (!shouldBlockLoaderForSsr()) {
      for (const [view, args] of reads) {
        void context.queryClient.prefetchQuery(legalAnalyticsQueryOptions(view, args)).catch(() => undefined)
      }
      return {}
    }
    const { readLegalAnalyticsForSsr } = await import('@/features/legal/api/legal-analytics-ssr')
    const results = await Promise.allSettled(
      reads.map(([view, args]) =>
        context.queryClient.ensureQueryData({
          ...legalAnalyticsQueryOptions(view, args),
          queryFn: () => readLegalAnalyticsForSsr(view, args),
          retry: false,
        }),
      ),
    )
    let seeded = true
    let analyticsUnavailable = false
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') return
      seeded = false
      // a 503 (no layer published yet, or busy): the page renders the calm panel on the server
      if ((r.reason as { kind?: unknown } | null)?.kind === 'unavailable') analyticsUnavailable = true
      const [view, args] = reads[j] ?? (['head', {}] as const)
      context.queryClient.removeQueries({ queryKey: legalAnalyticsQueryOptions(view, args).queryKey, exact: true })
    })
    return { seeded, analyticsUnavailable }
  },
  // Never stored by a shared cache, on every path (root, 25 November 2026; CACHE-001): the page renders in the
  // reader's language from their cookie, and the CDN does not key on `Vary: Cookie`. The server's own memo of
  // the aggregate answers keeps the render fast.
  headers: () => ({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' }),
  head: ({ match }) => buildLegislationSectionHead({ section: 'analytics', locale: match.context.locale, siteUrl: match.context.siteUrl, search: match.search as Record<string, unknown> }),
})
