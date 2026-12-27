import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { canReadLaterPagesNow } from '@/components/auth/use-paging-gate'
import { buildEventDocumentTitle, eventName } from '@/features/elections/catalog/elections-catalog-text'
import { electionsCatalogKeys, seedKeyOf } from '@/features/elections/lib/elections-catalog-keys'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import type { ElectionSeed } from '@/features/elections/results/lib/election-views'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import type { ElectionContestPage, ElectionEvent } from '@/schemas/elections-catalog'
import { isElectionRecordKey, parseElectionContestsSearch } from '@/schemas/elections-search'

export interface ElectionEditionLoaderData extends RecordUnread {
  readonly electionKey: string
  /** Present on a server render whose read succeeded; the page's own query reads it otherwise. */
  readonly event?: ElectionEvent
  /** The results of the first screen, each under the key it was read for. */
  readonly seed?: ElectionSeed
  /** A day's first contests, where the page opens on them, with the key they were read under: they seed a list only under the same key. */
  readonly contests?: { readonly occurrenceKey: string; readonly seedKey: string; readonly page: ElectionContestPage }
}

/**
 * One election event and what its first screen shows: the leading results,
 * and a day's contests only where the page opens on them (a filtered address,
 * a referendum's questions, an election with nothing for the whole country).
 * On the server all of it shares one short deadline: an event the API does
 * not have is a 404, a failed or late read a 503 whose page reads it again
 * in the browser (`markRecordUnread`), and a failed
 * result or list leaves the event standing. In the browser the loader starts
 * the same reads and returns at once. A key the API could never hold is no
 * page.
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
      const { prefetchElection } = await import('@/features/elections/results/hooks/prefetch-election')
      void prefetchElection(context.queryClient, electionKey, deps, listSearch).catch(() => undefined)
      return { electionKey }
    }
    const { readElectionEventForSsr } = await import('@/features/elections/api/elections-catalog-ssr')
    const read = await readElectionEventForSsr(electionKey, deps, abortController.signal, listSearch)
    if (read.event === null) throw notFound()
    if (!read.event) return { electionKey, ...(await markRecordUnread()) }
    return {
      electionKey,
      event: read.event,
      ...(read.seed ? { seed: read.seed } : {}),
      ...(read.contests
        ? {
            contests: {
              occurrenceKey: read.contests.occurrenceKey,
              seedKey: seedKeyOf(electionsCatalogKeys.contests(read.contests.occurrenceKey, read.contests.search)),
              page: read.contests.page,
            },
          }
        : {}),
    }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language: the shared Lingui instance may hold another request's by the time a head that waited on its loader runs.
  head: ({ params, loaderData, match }) => {
    if (loaderData?.recordUnread) return {}
    const translator = translatorFor(match.context.locale, match.pathname)
    // After a client-side navigation the loader returns no event: the query cache may hold it.
    const event = loaderData?.event ?? match.context.queryClient.getQueryData<ElectionEvent | null>(electionsCatalogKeys.event(params.electionKey)) ?? null
    const name = event ? eventName(translator, event) : params.electionKey
    return electionsPageHead({
      title: buildEventDocumentTitle(translator, { eventKey: params.electionKey, event }),
      description: translator._(msg`Rezultatele și prezența la vot pentru ${name}.`),
      siteUrl: match.context.siteUrl,
      path: `/alegeri/${encodeURIComponent(params.electionKey)}`,
      locale: match.context.locale,
      breadcrumb: {
        above: [
          { name: translator._(msg`Acasă`), path: '/' },
          { name: translator._(msg`Alegeri`), path: '/alegeri' },
        ],
        name,
      },
    })
  },
})
