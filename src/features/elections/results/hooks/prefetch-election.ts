import type { QueryClient } from '@tanstack/react-query'
import type { ElectionContestsSearch } from '@/schemas/elections-catalog'
import { electionContestsQueryOptions, electionEventQueryOptions, electionResultQueryOptions } from '../../hooks/use-elections-catalog'
import { contestsAskedFor, firstScreenOf } from '../lib/first-screen'

/** Starts the reads of an election's first screen once its record names them: the page then finds them under way. */
export async function prefetchElection(queryClient: QueryClient, eventKey: string, search: ElectionContestsSearch, readable: ElectionContestsSearch = search): Promise<void> {
  const event = await queryClient.fetchQuery(electionEventQueryOptions(eventKey))
  if (!event) return
  const asked = contestsAskedFor(event, search, readable)
  await Promise.all([
    ...firstScreenOf(event, search).map((source) => queryClient.prefetchQuery(electionResultQueryOptions(source.target))),
    ...(asked ? [queryClient.prefetchQuery(electionContestsQueryOptions(asked.occurrenceKey, asked.search))] : []),
  ])
}
