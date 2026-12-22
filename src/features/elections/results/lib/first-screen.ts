import type { ElectionContestsSearch, ElectionEvent } from '@/schemas/elections-catalog'
import { asksForContests, ballotDaysOf, contestDaysOf, selectBallotDay } from '../../lib/election-days'
import { leadingSource, sourcesOf, type ResultSource } from './election-views'

/** What an election's first screen needs, asked the same way by the server and by a visitor's next page. */

/** The day whose contests the page shows open, and the filters they are read with; `null` where the list stays closed. `readable` is the address without a page this visitor cannot read. */
export function contestsAskedFor(event: ElectionEvent, search: ElectionContestsSearch, readable: ElectionContestsSearch = search): { readonly occurrenceKey: string; readonly search: ElectionContestsSearch } | null {
  // A referendum's questions are its day's contests.
  const [first] = ballotDaysOf(event)
  if (event.family === 'referendum') return first ? { occurrenceKey: first.occurrenceKey, search: {} } : null
  if (asksForContests(event, search)) {
    const day = selectBallotDay(event, search.data)
    return day ? { occurrenceKey: day.occurrenceKey, search: readable } : null
  }
  // An election with nothing for the whole country shows its latest day's contests.
  const [latest] = contestDaysOf(event)
  return sourcesOf(event).length === 0 && latest ? { occurrenceKey: latest.occurrenceKey, search: {} } : null
}

/** The results the first screen is made of: every round or chamber the sentence and the figures speak of, else the leading one. */
export function firstScreenOf(event: ElectionEvent, search: ElectionContestsSearch): readonly ResultSource[] {
  const sources = sourcesOf(event)
  if (event.family !== 'local') return sources.filter((source): source is ResultSource => source.kind === 'result')
  const lead = leadingSource(event, sources, search)
  return lead?.kind === 'result' ? [lead] : []
}
