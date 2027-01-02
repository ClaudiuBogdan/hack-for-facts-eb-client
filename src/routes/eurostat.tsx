import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { getSiteUrl } from '@/config/env'
import { EurostatPage, ReleaseMissing } from '@/features/eurostat/explorer/explorer.page'
import { eurostatHead } from '@/features/eurostat/explorer/head'
import { asksForComparison, comparisonCode } from '@/features/eurostat/hub/address'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { createLogger } from '@/lib/logger'
import { buildRouteHead } from '@/lib/page-head'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'

/** No HTML is sent until the loader ends; past this the browser reads the release itself. */
const SSR_DEADLINE_MS = 5_000

/**
 * `/eurostat` — the main page over the published Eurostat catalogue: the search, the ready comparisons and every dataset,
 * each at its own `/eurostat/$code`. `publication` pins the release for the figures, the search and the links; without it
 * the current ones are shown. A pinned release that is not published is a 404, never another release.
 *
 * This address was once the comparison itself. A link that still asks for one (`indicator`, `peer`, `year`, `view`) goes
 * to its dataset's page with all it holds. Without a pin it also gets the current release with figures, because the
 * latest catalogue, which that page would open on, can be a later one without any.
 *
 * While only the catalogue is published, the read answers `null`, which is no failure. One that fails leaves the page
 * usable, so it is not a 503: the browser reads the figures again. It is taken out of the query cache, or the browser
 * would receive the error instead of reading.
 */
export const Route = createFileRoute('/eurostat')({
  ssr: true,
  loaderDeps: ({ search }) => {
    const asked = search as Record<string, unknown>
    return { publication: asked.publication, comparison: asksForComparison(asked) ? asked : undefined }
  },
  loader: async ({ context, deps, abortController }): Promise<void> => {
    const { comparison } = deps
    const openComparison = (publication: unknown) =>
      redirect({
        to: '/eurostat/$code',
        params: { code: comparisonCode(comparison?.indicator) },
        search: { ...comparison, publication } as never,
        replace: true,
      })
    // That page answers for the pin, a damaged one included.
    if (comparison && deps.publication !== undefined) throw openComparison(deps.publication)

    const { ReleaseMissingError, fetchRelease, readPin, releaseQueryOptions } =
      await import('@/features/eurostat/explorer/release')
    const pin = readPin(deps.publication)
    if (pin === null) throw notFound()
    const options = releaseQueryOptions(pin)
    if (!comparison && !shouldBlockLoaderForSsr()) {
      void context.queryClient.prefetchQuery(options)
      return
    }
    let current: string | undefined
    try {
      const release = await context.queryClient.fetchQuery({
        ...options,
        queryFn: () => fetchRelease(pin, withDeadline(abortController.signal, SSR_DEADLINE_MS)),
        retry: false,
      })
      current = release?.publication
    } catch (error) {
      context.queryClient.removeQueries({
        queryKey: options.queryKey,
        exact: true,
      })
      if (abortController.signal.aborted || comparison) throw error
      if (error instanceof ReleaseMissingError) throw notFound()
      createLogger('eurostat-route').error('Eurostat release loader failed', {
        error,
      })
    }
    if (comparison) throw openComparison(current)
  },
  headers: () => ({
    ...createNoStoreHeaders(),
    'CDN-Cache-Control': 'no-store',
  }),
  // Kept out of search until the page is released (docs/design/eurostat/launch-plan.md).
  head: ({ match }) =>
    buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/eurostat',
      locale: match.context.locale,
      ...eurostatHead(translatorFor(match.context.locale, match.pathname)),
      indexable: false,
    }),
  component: EurostatPage,
  notFoundComponent: ReleaseMissing,
})
