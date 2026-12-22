import { useQueries } from '@tanstack/react-query'
import type { ElectionContestPage, ElectionContestsSearch, ElectionEvent, ElectionResult } from '@/schemas/elections-catalog'
import { useMayoraltyEditions } from '../../analytics/hooks/use-elections-analytics'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import { electionResultQueryOptions, useElectionContests } from '../../hooks/use-elections-catalog'
import { ballotDaysOf } from '../../lib/election-days'
import { leadingSource, mayorCountsOf, mayoraltyView, questionSource, sourcesOf, viewOf, type MayorCounts, type ResultSource, type View, type ViewSource } from '../lib/election-views'

/** What the server read for this address: the leading results, and the mayoralties as their few counted lines. */
export interface ElectionSeed {
  readonly results: readonly { readonly key: string; readonly result: ElectionResult | null }[]
  readonly mayors?: MayorCounts
}

/** One result of the election and how its read stands: never an earlier round in the place of one that failed. */
export type ViewEntry =
  | { readonly state: 'served'; readonly source: ViewSource; readonly view: View }
  | { readonly state: 'pending' | 'error' | 'missing'; readonly source: ViewSource }

export interface ElectionViews {
  readonly entries: readonly ViewEntry[]
  /** The result the page opens on; `null` where the election has none for the whole country. */
  readonly leading: ViewEntry | null
  /** A referendum's questions are read first; until then nobody knows what the page leads with. */
  readonly listing: 'ready' | 'pending' | 'error'
  readonly edition: MayoraltyEdition | undefined
  readonly retry: () => void
}

/** The seed of a result, under the publication it was read for. */
export const seedKeyOfSource = ({ target }: ResultSource): string => JSON.stringify([target.occurrenceKey, target.office, target.contestKey, target.jurisdiction.placeKey, target.activatedAt ?? null])

const NO_FILTERS: ElectionContestsSearch = {}

export function useElectionViews({ event, search, seed, contests: seededContests }: {
  readonly event: ElectionEvent
  readonly search: Pick<ElectionContestsSearch, 'total'>
  readonly seed?: ElectionSeed
  /** A referendum's questions, where the server read them. */
  readonly contests?: ElectionContestPage
}): ElectionViews {
  const day = ballotDaysOf(event)[0]
  const isReferendum = event.family === 'referendum'
  const contests = useElectionContests(isReferendum && day ? day.occurrenceKey : null, NO_FILTERS, seededContests)
  const sources: readonly ViewSource[] = isReferendum && day ? (contests.data?.items ?? []).map((contest) => questionSource(day, contest)) : sourcesOf(event)

  const asked = sources.filter((source): source is ResultSource => source.kind === 'result')
  const results = useQueries({
    queries: asked.map((source) => {
      const seeded = seed?.results.find((item) => item.key === seedKeyOfSource(source))
      return { ...electionResultQueryOptions(source.target), ...(seeded ? { initialData: seeded.result } : {}) }
    }),
  })
  const counted = sources.find((source) => source.kind === 'mayoralties')
  const [edition] = useMayoraltyEditions(counted ? [counted.year] : [])

  const entries = sources.map((source): ViewEntry => {
    if (source.kind === 'mayoralties') {
      const counts = edition?.data ? mayorCountsOf(edition.data) : seed?.mayors
      if (counts) return counts.counted > 0 ? { state: 'served', source, view: mayoraltyView(source, counts) } : { state: 'missing', source }
      return { state: edition?.isError ? 'error' : 'pending', source }
    }
    const read = results[asked.indexOf(source)]
    if (read?.data) {
      const view = viewOf(source, read.data)
      return view.rows.length > 0 ? { state: 'served', source, view } : { state: 'missing', source }
    }
    if (read?.data === null) return { state: 'missing', source }
    return { state: read?.isError ? 'error' : 'pending', source }
  })
  const lead = leadingSource(event, sources, search)
  const listing = !isReferendum || contests.data ? 'ready' : contests.isError ? 'error' : 'pending'
  return {
    entries,
    leading: entries.find((entry) => entry.source === lead) ?? null,
    listing,
    edition: edition?.data,
    retry: () => {
      for (const read of [...results, ...(edition ? [edition] : []), ...(isReferendum ? [contests] : [])]) if (read.isError) void read.refetch()
    },
  }
}
