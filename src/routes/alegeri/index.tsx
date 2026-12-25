import { createFileRoute } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import type { LocalMandates } from '@/features/elections/analytics/lib/mandates'
import type { PartyResults } from '@/features/elections/analytics/lib/parties'
import { buildCatalogDocumentTitle } from '@/features/elections/catalog/elections-catalog-text'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import type { ElectionEventPage } from '@/schemas/elections-catalog'
import { parseElectionsFrontDoorSearch } from '@/schemas/elections-search'

export interface ElectionsFrontDoorLoaderData {
  /** Each present on a server render whose read succeeded; the page's own queries read the rest in the browser. */
  readonly events?: ElectionEventPage
  readonly mandates?: LocalMandates
  readonly parties?: PartyResults
}

/**
 * `/alegeri` — the elections front door (owner, 28–30 November 2026). Every election event, the local mandates and
 * the six national party results are read on the server under the elections pages' short deadline, in parallel, so
 * a shared link and a crawler get the head, the figures and the first bands; none of them names a person. In the
 * browser the loader starts the same reads and returns at once. The page reads no key: an old `?pagina=` link
 * (the list this page held before) lands on the bare page.
 */
export const Route = createFileRoute('/alegeri/')({
  ssr: true,
  validateSearch: parseElectionsFrontDoorSearch,
  loader: async ({ context, abortController }): Promise<ElectionsFrontDoorLoaderData> => {
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/elections/analytics/hooks/use-elections-analytics')
      void context.queryClient.prefetchQuery(hooks.allElectionEventsQueryOptions()).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.localMandatesQueryOptions()).catch(() => undefined)
      void context.queryClient.prefetchQuery(hooks.partyResultsQueryOptions()).catch(() => undefined)
      return {}
    }
    const ssr = await import('@/features/elections/analytics/api/elections-analytics-ssr')
    const [events, mandates, parties] = await Promise.all([
      ssr.readAllEventsForSsr(abortController.signal),
      ssr.readLocalMandatesForSsr(abortController.signal),
      ssr.readPartyResultsForSsr(abortController.signal),
    ])
    return { ...(events ? { events } : {}), ...(mandates ? { mandates } : {}), ...(parties ? { parties } : {}) }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language: the shared Lingui instance may hold another request's by the time a head that waited on its loader runs.
  head: ({ match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    return electionsPageHead({
      title: buildCatalogDocumentTitle(translator),
      description: translator._(msg`Cum a votat România: voturile, mandatele și prezența la alegerile din 1990 încoace, pe județe și localități, din rezultatele oficiale.`),
      siteUrl: match.context.siteUrl,
      path: '/alegeri',
      locale: match.context.locale,
    })
  },
})
