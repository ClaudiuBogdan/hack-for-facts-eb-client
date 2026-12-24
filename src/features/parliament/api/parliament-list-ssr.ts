import type { QueryClient } from '@tanstack/react-query'
import type { ParliamentAgendaList } from '@/schemas/parliament'
import { parliamentAgendasQuery, parliamentFreshnessQuery, parliamentHubFollowUpQuery, parliamentHubQuery, votesBrowseKey } from '../hooks/parliament-hub-queries'
import { parliamentBillsListQuery, parliamentBillStatusCountsQuery } from '../hooks/use-bills-list'
import { chamberCommitteesRead, committeesListQuery } from '../hooks/use-committees-list'
import { stenogrameSittingsKey } from '../hooks/use-stenograme-lists'
import { transcriptReachQuery } from '../hooks/use-transcript-gaps'
import { billsReadSearch, readBillsQuestion } from '../lib/bills-list-question'
import { resolveCommitteesListSearch } from '../lib/committees-list-search'
import type { ParliamentListSectionId } from '../lib/parliament-sections'
import { transcriptDueDay } from '../lib/transcript-gap'
import { votesListRead } from '../lib/votes-register'
import { fetchParliamentStenogramSessions, fetchParliamentVotes } from './parliament-api'
import { seedRead } from './parliament-hub-ssr'

/** Longer than what stands beside a page's own content may take (`kept-side-read.ts`, 300 ms): here the list is the page, and a late one leaves it out of every cache. */
const LIST_WAIT_MS = 2_000

/** What each list reads for its first page, without a filter: whether every read was there in time. */
const SEEDS: Readonly<Record<ParliamentListSectionId, (queryClient: QueryClient, now: Date) => Promise<readonly boolean[]>>> = {
  voturi: async (queryClient) => {
    const search = votesListRead({})
    return [
      await seedRead(queryClient, {
        queryKey: votesBrowseKey(search),
        // The register consumes an infinite query. Hydrate only its first page.
        queryFn: async () => ({ pages: [await fetchParliamentVotes(search, undefined)], pageParams: [undefined] }),
      }, LIST_WAIT_MS),
    ]
  },
  proiecte: (queryClient) => {
    const search = billsReadSearch(readBillsQuestion({}), 1)
    return Promise.all([
      seedRead(queryClient, parliamentBillsListQuery(search), LIST_WAIT_MS),
      seedRead(queryClient, parliamentBillStatusCountsQuery(search), LIST_WAIT_MS),
    ])
  },
  // The newest agenda stands opened over the list: its first points need its key, within the same wait.
  agenda: async (queryClient) => {
    const started = Date.now()
    const agendas = parliamentAgendasQuery(1)
    if (!(await seedRead(queryClient, agendas, LIST_WAIT_MS))) return [false]
    const points = parliamentHubFollowUpQuery(queryClient.getQueryData<ParliamentAgendaList>(agendas.queryKey))
    return points ? [await seedRead(queryClient, points, LIST_WAIT_MS - (Date.now() - started))] : [true]
  },
  comisii: (queryClient) => {
    const search = resolveCommitteesListSearch({})
    return Promise.all((['camera_deputatilor', 'senat'] as const).map((chamber) => seedRead(queryClient, committeesListQuery(chamberCommitteesRead(chamber, search)), LIST_WAIT_MS)))
  },
  // The groups and the source line. The seats and the list of members are read in the browser.
  grupuri: (queryClient) => Promise.all([parliamentHubQuery(), parliamentFreshnessQuery()].map((query) => seedRead(queryClient, query, LIST_WAIT_MS))),
  stenograme: (queryClient, now) =>
    Promise.all([
      seedRead(queryClient, {
        queryKey: stenogrameSittingsKey(undefined, undefined),
        queryFn: async () => ({ pages: [await fetchParliamentStenogramSessions(undefined, undefined, undefined)], pageParams: [undefined] }),
      }, LIST_WAIT_MS),
      // Where a chamber's transcripts stop is said over the rows.
      seedRead(queryClient, transcriptReachQuery(transcriptDueDay(now)), LIST_WAIT_MS),
    ]),
}

/** Fixed anonymous reads only. Never pass a request's filters, cursor or later pages to the shared memo. */
export async function seedParliamentList(queryClient: QueryClient, page: ParliamentListSectionId, now: Date): Promise<boolean> {
  return (await SEEDS[page](queryClient, now)).every(Boolean)
}
