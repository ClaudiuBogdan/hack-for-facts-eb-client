import { useQuery } from '@tanstack/react-query'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { useAllElectionEvents, useMayoraltyEditions, useReferendums } from '../../analytics/hooks/use-elections-analytics'
import { MAYORALTY_YEARS } from '../../analytics/lib/mayoralties'
import { REFERENDUM_QUESTIONS } from '../../analytics/lib/referendum-questions'
import { referendumDaysOf } from '../../analytics/lib/referendums'
import { fetchEditionResults } from '../../api/elections-catalog-api'
import { ballotDaysOf } from '../../lib/election-days'
import { electionsCatalogKeys } from '../../lib/elections-catalog-keys'
import { answerOf, type Contender } from '../lib/contenders'
import { isMayoralties, isPartialElection, leaderOf, leadingSource, mayorCountsOf, mayorYearOf, mayoraltyView, sourcesOf, viewOf, type ResultSource, type View } from '../lib/election-views'

const STALE_TIME = 10 * 60_000

/** One election of the strip: its year, who came first and how much of it they took. */
export interface Edition {
  readonly eventKey: string
  /** The year; two elections of one year carry their month too. */
  readonly label: string
  readonly year: number
  /** `first`: known. `annulled`, `local` (one place's referendum), `none` (no first in the data), or how the read stands. */
  readonly state: 'first' | 'annulled' | 'local' | 'none' | 'pending' | 'error'
  readonly leader: Contender | null
  /** The leader's part of the votes, or of the mayoralties counted (0–1); `null` where the order is by seats, which is no share of votes. */
  readonly part: number | null
  readonly bySeats: boolean
  /** A referendum whose answer did not count: too few voted. */
  readonly invalid: boolean
}

type Answer = Pick<Edition, 'state' | 'leader' | 'part' | 'bySeats'>

const answer = (state: Edition['state'], leader: Contender | null = null, part: number | null = null, bySeats = false): Answer => ({ state, leader, part, bySeats })
const NONE = answer('none')

function answerOfView(view: View): Answer {
  const leader = leaderOf(view)
  if (leader?.kind !== 'first') return NONE
  const { first } = leader
  if (view.measure === 'votes') return answer('first', first, first.share)
  // Town halls won are what a local strip compares; a chamber's seats are not votes.
  if (!isMayoralties(view.source)) return answer('first', first, null, true)
  const won = view.rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  return answer('first', first, first.seats === null || won === 0 ? null : first.seats / won)
}

const lastDayOf = (event: ElectionEvent) => {
  const days = ballotDaysOf(event)
  return days[days.length - 1]?.ballotDate ?? ''
}
const REFERENDUM_DAYS: ReadonlySet<string> = new Set(Object.values(REFERENDUM_QUESTIONS).map(({ occurrence }) => occurrence))

/** București 2024 and Sânger 2026: an API that sends no `contestKey` does not say whose a referendum is. One that is neither here nor in REFERENDUM_DAYS stays unlabelled. */
const LOCAL_REFERENDUMS: ReadonlySet<string> = new Set(['ro:referendum:2024', 'ro:referendum:2026:2026-06-14'])

/**
 * Every election of the same kind, oldest first, each with who came first in it. A read that fails leaves the years as
 * links: „nothing in the data" is never said of a read that did not arrive. `others` holds the four other mayoralty
 * tables back until the page's own result stands.
 */
export function useEditions(event: ElectionEvent, others: boolean): { readonly editions: readonly Edition[]; readonly listing: 'ready' | 'pending' | 'error'; readonly retry: (() => void) | null } {
  const events = useAllElectionEvents()
  const same = (events.data?.items ?? [event])
    .filter((item) => item.family === event.family && !isPartialElection(item))
    .sort((a, b) => lastDayOf(a).localeCompare(lastDayOf(b)))

  // The mayoralties are counted from their tables; every other election's deciding result comes in one request.
  const asked = event.family === 'referendum' ? [] : same.flatMap((item) => {
    const lead = leadingSource(item, sourcesOf(item), {})
    return lead?.kind === 'result' ? [{ eventKey: item.eventKey, source: lead }] : []
  })
  const targets = asked.map(({ source }) => source.target)
  const results = useQuery({
    queryKey: electionsCatalogKeys.editions(targets),
    queryFn: ({ signal }) => fetchEditionResults(targets, signal),
    enabled: events.data !== undefined && targets.length > 0,
    staleTime: STALE_TIME,
  })
  const own = mayorYearOf(event)
  const years = event.family !== 'local' ? [] : MAYORALTY_YEARS.filter((year) => others || year === own)
  const mayors = useMayoraltyEditions(years)
  const referendums = useReferendums(event.family === 'referendum')
  const referendumDays = referendums.data ? referendumDaysOf(referendums.data, () => null) : []

  const ofReferendum = (item: ElectionEvent): Answer => {
    const offices = item.occurrences.flatMap((day) => day.offices)
    if (LOCAL_REFERENDUMS.has(item.eventKey) || (offices.length > 0 && offices.every((entry) => /:(?:uat:\d+|county:[A-Z]{1,2})$/u.test(entry.contestKey ?? '')))) return answer('local')
    const day = item.occurrences.find((occurrence) => REFERENDUM_DAYS.has(occurrence.occurrenceKey))
    if (!day) return NONE
    if (!referendums.data) return answer(referendums.isError ? 'error' : 'pending')
    const question = referendumDays.find((entry) => entry.occurrence === day.occurrenceKey)?.questions[0]
    if (!question || question.yes === null || question.no === null || question.yes === question.no) return NONE
    const leader = question.yes > question.no ? answerOf('Da', question.yes) : answerOf('Nu', question.no)
    return answer('first', leader, leader.share)
  }
  const ofResult = (source: ResultSource, index: number): Answer => {
    const result = results.data?.[index]
    if (results.data === undefined) return answer(results.isError ? 'error' : 'pending')
    return result ? answerOfView(viewOf(source, result)) : NONE
  }
  const answerFor = (item: ElectionEvent): Answer => {
    if (item.family === 'referendum') return ofReferendum(item)
    if (item.occurrences.every((day) => day.status === 'annulled')) return answer('annulled')
    const index = asked.findIndex((entry) => entry.eventKey === item.eventKey)
    const entry = asked[index]
    if (entry) return ofResult(entry.source, index)
    const lead = leadingSource(item, sourcesOf(item), {})
    if (lead?.kind !== 'mayoralties') return NONE
    const read = mayors[years.indexOf(lead.year)]
    if (read?.data) return answerOfView(mayoraltyView(lead, mayorCountsOf(read.data)))
    return answer(read?.isError ? 'error' : 'pending')
  }

  const failed = [events, results, referendums, ...mayors].filter((read) => read.isError)
  return {
    // Until the list of elections is read nobody knows the other years: not „none".
    listing: events.data ? 'ready' : events.isError ? 'error' : 'pending',
    editions: same.map((item): Edition => {
      const twin = same.some((other) => other !== item && other.year === item.year)
      return { eventKey: item.eventKey, year: item.year, label: twin ? `${lastDayOf(item).slice(5, 7)}.${item.year}` : String(item.year), invalid: item.occurrences.some((day) => day.referendumValidity === 'quorum_not_met'), ...answerFor(item) }
    }),
    retry: failed.length > 0 ? () => failed.forEach((read) => void read.refetch()) : null,
  }
}
