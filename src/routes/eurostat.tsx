import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { EurostatPage, ReleaseMissing } from '@/features/eurostat/explorer/explorer.page'
import { createNoStoreHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { createLogger } from '@/lib/logger'
import { buildRouteHead } from '@/lib/page-head'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'

/** No HTML is sent until the loader ends; past this the browser reads the release itself. */
const SSR_DEADLINE_MS = 5_000

/**
 * `/eurostat` — Romania beside the EU or one member state, one Eurostat indicator at a time, from our published copy.
 * `publication` pins the release, so a shared link keeps its figures; without it the current release is shown. A pinned
 * release that is not published is a 404, never another release. The explorer reads the rest of the address
 * (`indicator`, `peer`, `year`, `view`) and reports what it cannot use.
 *
 * The server puts the release in the query cache, which carries it to the browser. One that fails is taken out again, or
 * the browser would receive the error instead of reading.
 */
export const Route = createFileRoute('/eurostat')({
  ssr: true,
  loaderDeps: ({ search }) => ({
    publication: (search as Record<string, unknown>).publication,
  }),
  loader: async ({ context, deps, abortController }): Promise<RecordUnread> => {
    const { ReleaseMissingError, fetchRelease, readPin, releaseQueryOptions } =
      await import('@/features/eurostat/explorer/release')
    const pin = readPin(deps.publication)
    if (pin === null) throw notFound()
    const options = releaseQueryOptions(pin)
    if (!shouldBlockLoaderForSsr()) {
      void context.queryClient.prefetchQuery(options)
      return {}
    }
    try {
      await context.queryClient.fetchQuery({
        ...options,
        queryFn: () => fetchRelease(pin, withDeadline(abortController.signal, SSR_DEADLINE_MS)),
        retry: false,
      })
      return {}
    } catch (error) {
      context.queryClient.removeQueries({
        queryKey: options.queryKey,
        exact: true,
      })
      if (abortController.signal.aborted) throw error
      if (error instanceof ReleaseMissingError) throw notFound()
      createLogger('eurostat-route').error('Eurostat release loader failed', {
        error,
      })
      return markRecordUnread()
    }
  },
  headers: () => ({
    ...createNoStoreHeaders(),
    'CDN-Cache-Control': 'no-store',
  }),
  // Kept out of search until the page is released (docs/design/eurostat/launch-plan.md).
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: '/eurostat',
      locale: match.context.locale,
      title: `${translator._(msg`România în Europa, în date Eurostat`)} — Transparenta.eu`,
      description: translator._(
        msg`Compară România cu Uniunea Europeană sau cu un stat membru: finanțe publice, sărăcie, șomaj și PIB pe locuitor, din datele publicate de Eurostat.`
      ),
      indexable: false,
    })
  },
  component: EurostatPage,
  notFoundComponent: ReleaseMissing,
})
