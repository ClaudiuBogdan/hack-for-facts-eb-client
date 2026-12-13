import type { NationalResultSeed } from '@/features/elections/api/elections-catalog-ssr'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { canReadLaterPagesNow } from '@/components/auth/use-paging-gate'
import { getSiteUrl } from '@/config/env'
import { buildEventDocumentTitle, eventName } from '@/features/elections/catalog/elections-catalog-text'
import { selectBallotDay } from '@/features/elections/lib/election-days'
import { electionsCatalogKeys, seedKeyOf } from '@/features/elections/lib/elections-catalog-keys'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import type { ElectionContestPage, ElectionEvent } from '@/schemas/elections-catalog'
import { isElectionRecordKey, parseElectionContestsSearch } from '@/schemas/elections-search'

export interface ElectionEditionLoaderData {
  readonly electionKey: string
  /** Present on a server render whose read succeeded; the page's own query reads it otherwise. */
  readonly event?: ElectionEvent
  /** The first contests of the day the address names, with the key they were read under: they seed the list only under the same key. */
  readonly national?: NationalResultSeed
  readonly contests?: { readonly occurrenceKey: string; readonly seedKey: string; readonly page: ElectionContestPage }
}

/**
 * One election event and a page of one ballot day's contests. On the server
 * the event is read, then the contests of the day the address names, both
 * within one short deadline: an event the API does not have is a 404, a
 * failed read is the page's own retry, and a failed contest list leaves the
 * event standing. In the browser the loader starts both reads, the second
 * once the first names the day, and returns at once. A key the API could
 * never hold is no page.
 *
 * The contests' first page is open to everyone; a later one needs a
 * signed-in visitor (owner, 1 December 2026). A server render is anonymous,
 * and a browser that does not know the visitor signed in reads as one: both
 * read the first page whatever `pagina` says, under the first page's key, as
 * the page itself does until the visitor is known.
 */
export const Route = createFileRoute('/alegeri/$electionKey')({
  ssr: true,
  validateSearch: parseElectionContestsSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps, abortController }): Promise<ElectionEditionLoaderData> => {
    const { electionKey } = params
    if (!isElectionRecordKey(electionKey)) throw notFound()
    const listSearch = canReadLaterPagesNow() ? deps : { ...deps, pagina: undefined }
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/elections/hooks/use-elections-catalog')
      const { queryClient } = context
      void queryClient
        .fetchQuery(hooks.electionEventQueryOptions(electionKey))
        .then((event) => {
          const day = event ? selectBallotDay(event, deps.data) : null
          return day ? queryClient.prefetchQuery(hooks.electionContestsQueryOptions(day.occurrenceKey, listSearch)) : undefined
        })
        .catch(() => undefined)
      return { electionKey }
    }
    const { readElectionEventForSsr } = await import('@/features/elections/api/elections-catalog-ssr')
    const read = await readElectionEventForSsr(electionKey, listSearch, abortController.signal)
    if (read.event === null) throw notFound()
    return {
      electionKey,
      ...(read.event ? { event: read.event } : {}),
      ...(read.national ? { national: read.national } : {}),
      ...(read.contests
        ? {
            contests: {
              occurrenceKey: read.contests.occurrenceKey,
              seedKey: seedKeyOf(electionsCatalogKeys.contests(read.contests.occurrenceKey, listSearch)),
              page: read.contests.page,
            },
          }
        : {}),
    }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language: the shared Lingui instance may hold another request's by the time a head that waited on its loader runs.
  head: ({ params, loaderData, match }) => {
    const translator = translatorFor(match.context.locale, match.pathname)
    // After a client-side navigation the loader returns no event: the query cache may hold it.
    const event = loaderData?.event ?? match.context.queryClient.getQueryData<ElectionEvent | null>(electionsCatalogKeys.event(params.electionKey)) ?? null
    const name = event ? eventName(translator, event) : params.electionKey
    return electionsPageHead({
      title: buildEventDocumentTitle(translator, { eventKey: params.electionKey, event }),
      description: translator._(msg`Rezultatele și prezența la vot pentru ${name}.`),
      canonical: `${getSiteUrl()}/alegeri/${encodeURIComponent(params.electionKey)}`,
    })
  },
})
