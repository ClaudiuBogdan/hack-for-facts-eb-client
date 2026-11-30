import type { ElectionEventPage } from '@/schemas/elections-catalog'
import type { LocalMandates } from '../lib/mandates'
import type { PartyResults } from '../lib/parties'
import { deadline, settle } from '../../api/elections-catalog-ssr'
import { fetchElectionEventsPage } from '../../api/elections-catalog-api'
import { fetchLocalMandates, fetchPartyResults } from './elections-analytics-api'

/**
 * The elections pages' server reads, for their route loaders only, each under the elections pages' deadline. A
 * read that fails or runs past it is left out, and the page's own query reads it in the browser. A county's council
 * is read in the browser only: it is one county's figures, under the national ones the server sends. Nothing read
 * here names a person: the president's band, the one with ballot names, reads in the browser alone.
 */
export async function readLocalMandatesForSsr(signal: AbortSignal): Promise<LocalMandates | undefined> {
  return settle('local-mandates', () => fetchLocalMandates(deadline(signal)))
}

/** The front door's figures and Parliament band: the six national party results, folded into lines. */
export async function readPartyResultsForSsr(signal: AbortSignal): Promise<PartyResults | undefined> {
  return settle('party-results', () => fetchPartyResults(deadline(signal)))
}

/** Every election event (the front door's head, figures and list), as `useAllElectionEvents` reads them. */
export async function readAllEventsForSsr(signal: AbortSignal): Promise<ElectionEventPage | undefined> {
  return settle('all-events', () => fetchElectionEventsPage(1, 100, deadline(signal)))
}
