import { createFileRoute, notFound } from '@tanstack/react-router'
import { msg } from '@lingui/core/macro'
import { buildContestDocumentTitle, contestPlaceLabel, eventName, officeLabel } from '@/features/elections/catalog/elections-catalog-text'
import { placeTitle } from '@/features/elections/results/lib/contest-words'
import { isSingleSeatOffice } from '@/features/elections/lib/ballot-candidate'
import { isReferendumBallot } from '@/features/elections/catalog/elections-catalog-text'
import { electionResultTarget, electionsCatalogKeys } from '@/features/elections/lib/elections-catalog-keys'
import { electionsNoStoreHeaders, electionsPageHead } from '@/features/elections/lib/elections-head'
import { translatorFor } from '@/lib/i18n'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import type { ElectionContest, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { isElectionRecordKey, parseElectionScopeSearch } from '@/schemas/elections-search'

export interface ElectionContestLoaderData extends RecordUnread {
  readonly contestKey: string
  readonly scopeKey?: string
  /** Present on a server render whose read succeeded; the page's own query reads it otherwise. */
  readonly contest?: ElectionContest
  /** The contest's figures (`null`: its place has none); absent when the read failed. */
  readonly result?: ElectionResult | null
  /** The contest's event, for its name and ballot day; absent when the read failed. */
  readonly event?: ElectionEvent
}

/**
 * One contest and its figures. On the server the contest is read, then its
 * figures and its event side by side, all within one short deadline: a
 * contest the API does not have is a 404, a failed or late read a 503 whose
 * page reads it again in the browser (`markRecordUnread`). In the browser the loader starts the reads, the second pair once the
 * contest is known, and returns at once. A key the API could never hold is no
 * page.
 */
export const Route = createFileRoute('/alegeri/contest/$contestKey')({
  ssr: true,
  validateSearch: parseElectionScopeSearch,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, params, deps, abortController }): Promise<ElectionContestLoaderData> => {
    const { contestKey } = params
    const scopeKey = deps?.loc
    if (!isElectionRecordKey(contestKey)) throw notFound()
    if (!shouldBlockLoaderForSsr()) {
      const hooks = await import('@/features/elections/hooks/use-elections-catalog')
      const { queryClient } = context
      void queryClient
        .fetchQuery(hooks.electionContestQueryOptions(contestKey))
        .then((contest) =>
          contest
            ? Promise.all([
                queryClient.prefetchQuery(hooks.electionResultQueryOptions(electionResultTarget(contest, scopeKey))),
                queryClient.prefetchQuery(hooks.electionEventQueryOptions(contest.eventKey)),
              ])
            : undefined,
        )
        .catch(() => undefined)
      return { contestKey, ...(scopeKey ? { scopeKey } : {}) }
    }
    const { readElectionContestForSsr } = await import('@/features/elections/api/elections-catalog-ssr')
    const read = scopeKey ? await readElectionContestForSsr(contestKey, abortController.signal, scopeKey) : await readElectionContestForSsr(contestKey, abortController.signal)
    if (read.contest === null) throw notFound()
    if (!read.contest) return { contestKey, ...(scopeKey ? { scopeKey } : {}), ...(await markRecordUnread()) }
    return {
      contestKey,
      ...(scopeKey ? { scopeKey } : {}),
      contest: read.contest,
      ...(read.result !== undefined ? { result: read.result } : {}),
      // An event the API no longer has leaves the contest with its key only.
      ...(read.event ? { event: read.event } : {}),
    }
  },
  headers: electionsNoStoreHeaders,
  // In the request's own language: the shared Lingui instance may hold another request's by the time a head that waited on its loader runs.
  head: ({ params, loaderData, match }) => {
    if (loaderData?.recordUnread) return {}
    const translator = translatorFor(match.context.locale, match.pathname)
    // After a client-side navigation the loader returns no contest: the query cache may hold it.
    const contest =
      loaderData?.contest ?? match.context.queryClient.getQueryData<ElectionContest | null>(electionsCatalogKeys.contest(params.contestKey)) ?? null
    const place = contest ? contestPlaceLabel(translator, contest) : null
    const office = contest ? officeLabel(translator, contest.office) : null
    const event = loaderData?.event
    return electionsPageHead({
      title: buildContestDocumentTitle(translator, { contestKey: params.contestKey, place, office }),
      description: contest?.ballotQuestion ?? (
        contest && place && office && !isReferendumBallot(contest.office)
          ? translator._(isSingleSeatOffice(contest.office)
            ? msg`Scrutinul pentru funcția ${office} în ${place}: voturile candidaților și prezența la vot, unde sunt publicate.`
            : msg`Scrutinul pentru funcția ${office} în ${place}: voturile partidelor și prezența la vot, unde sunt publicate.`)
          : translator._(msg`Un scrutin dintr-o alegere: voturile și prezența la vot, unde sunt publicate.`)),
      siteUrl: match.context.siteUrl,
      path: `/alegeri/contest/${encodeURIComponent(params.contestKey)}`,
      locale: match.context.locale,
      breadcrumb: {
        above: [
          { name: translator._(msg`Acasă`), path: '/' },
          { name: translator._(msg`Alegeri`), path: '/alegeri' },
          ...(event ? [{ name: eventName(translator, event), path: `/alegeri/${encodeURIComponent(event.eventKey)}` }] : []),
        ],
        // The place as the page's heading writes it.
        name: contest && office ? `${placeTitle(translator, contest)} · ${office}` : params.contestKey,
      },
    })
  },
})
