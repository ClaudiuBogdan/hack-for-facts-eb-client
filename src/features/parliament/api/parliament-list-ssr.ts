import type { QueryClient } from '@tanstack/react-query'
import { createBoundedRead } from '@/lib/ssr/bounded-read'
import { sideRead } from '@/lib/ssr/side-read'
import type { ParliamentAgendaList, ParliamentVotesList } from '@/schemas/parliament'
import { ParliamentBillsListSearchSchema, ParliamentVotesListSearchSchema } from '@/schemas/parliament-search'
import { parliamentAgendasQuery, parliamentFreshnessQuery, parliamentHubFollowUpQuery, parliamentHubQuery, votesBrowseKey } from '../hooks/parliament-hub-queries'
import { billStatusCountsFilter, parliamentBillsListQuery, parliamentBillStatusCountsQuery } from '../hooks/use-bills-list'
import { chamberCommitteesRead, committeesListQuery } from '../hooks/use-committees-list'
import { stenogrameSittingsKey } from '../hooks/use-stenograme-lists'
import { transcriptReachQuery } from '../hooks/use-transcript-gaps'
import { billsReadSearch, readBillsQuestion } from '../lib/bills-list-question'
import { resolveCommitteesListSearch } from '../lib/committees-list-search'
import type { ParliamentListSectionId } from '../lib/parliament-sections'
import { transcriptDueDay } from '../lib/transcript-gap'
import { votesListRead } from '../lib/votes-register'
import { fetchParliamentStenogramSessions, fetchParliamentVotes } from './parliament-api'
import { fetchParliamentBillsList, fetchParliamentBillStatusCounts } from './parliament-bills-list-api'
import { seedRead } from './parliament-hub-ssr'

/** Longer than what stands beside a page's own content may take (`kept-side-read.ts`): here the list is the page. */
const LIST_WAIT_MS = 2_000

/** The register consumes an infinite query. Hydrate only its first page. */
const firstPageOf = async (votes: Promise<ParliamentVotesList>) => ({ pages: [await votes], pageParams: [undefined] })

/** What each list reads for its first page, without a filter: whether every read was there in time. */
const SEEDS: Readonly<Record<ParliamentListSectionId, (queryClient: QueryClient, now: Date) => Promise<readonly boolean[]>>> = {
  voturi: async (queryClient) => [await seedRead(queryClient, { queryKey: votesBrowseKey(votesListRead({})), queryFn: () => firstPageOf(fetchParliamentVotes(votesListRead({}), undefined)) }, LIST_WAIT_MS)],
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

/** The reads of a search are bounded. */
const searchRead = createBoundedRead('parliament-list-search', { atOnce: 8, limitMs: 10_000 })

/** One read for an address of its own, waited for as long as a list's first page. It never goes into the shared memo. */
async function seedOwnRead(queryClient: QueryClient, queryKey: readonly unknown[], read: (signal: AbortSignal | undefined) => Promise<unknown>): Promise<boolean> {
  const data = await sideRead(() => searchRead(read), undefined, { ms: LIST_WAIT_MS, isServer: true })
  if (data === undefined) return false
  queryClient.setQueryData(queryKey, data)
  return true
}

/** The bills of a search or a filter: the first page. A later one is read for a signed-in reader only, in the browser. */
export async function seedSearchedBills(queryClient: QueryClient, address: object): Promise<boolean> {
  const question = readBillsQuestion(ParliamentBillsListSearchSchema.parse(address))
  if (question.page > 1) return true
  const search = billsReadSearch(question, 1)
  const seeded = await Promise.all([
    seedOwnRead(queryClient, parliamentBillsListQuery(search).queryKey, (signal) => fetchParliamentBillsList(search, signal)),
    seedOwnRead(queryClient, parliamentBillStatusCountsQuery(search).queryKey, (signal) => fetchParliamentBillStatusCounts(billStatusCountsFilter(search), signal)),
  ])
  return seeded.every(Boolean)
}

/** The votes of a search or a filter: the first page of the register. A list filtered by a group is read in the browser. */
export async function seedSearchedVotes(queryClient: QueryClient, address: object): Promise<boolean> {
  const search = votesListRead(ParliamentVotesListSearchSchema.parse(address))
  return search.grupVot !== undefined || seedOwnRead(queryClient, votesBrowseKey(search), (signal) => firstPageOf(fetchParliamentVotes(search, undefined, signal)))
}

/** Fixed anonymous reads only. Never pass a request's filters, cursor or later pages to the shared memo. */
export async function seedParliamentList(queryClient: QueryClient, page: ParliamentListSectionId, now: Date): Promise<boolean> {
  return (await SEEDS[page](queryClient, now)).every(Boolean)
}
