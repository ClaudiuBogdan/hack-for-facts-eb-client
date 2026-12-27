import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { placeIdentityResponseSchema, placeJurisdictionSchema, placeTalliesResponseSchema, placeTurnoutsResponseSchema } from '@/schemas/elections-results'
import { deadline, settle } from '../../api/elections-catalog-ssr'
import { isSingleSeatOffice } from '../../lib/ballot-candidate'
import { createBoundedRead } from '@/lib/ssr/bounded-read'
import { createKeptSideRead } from '@/lib/ssr/kept-side-read'
import { sideRead } from '@/lib/ssr/side-read'
import { CAPITAL, identityContestKey, identityOf, placeBallotsOf, placeBatchOf, placeElections, placeLeadsOf, placeQuery, placeTurnoutsOf, placeVariables, rowsShown, type PlaceBallot, type PlaceBatch, type PlaceElection, type PlaceIdentity, type PlaceLead, type PlaceTurnout } from '../lib/place'

/** Resolve a current place from its own mayor's contest, including the general mayor for the capital. */
export const PLACE_IDENTITY_QUERY = /* GraphQL */ `
  query ElectionsPlaceIdentity($contestKey: ID!) {
    electionContest(contestKey: $contestKey) { jurisdiction { placeKey placeType sirutaCode countyCode name countyName } }
  }
`

async function fetchCurrentPlaceIdentity(siruta: string, signal?: AbortSignal): Promise<PlaceIdentity | null> {
  const data = await graphqlQuery<unknown>(PLACE_IDENTITY_QUERY, { contestKey: identityContestKey(siruta) }, { operationName: 'ElectionsPlaceIdentity', signal, auth: 'none' })
  const contest = placeIdentityResponseSchema.parse(data).electionContest
  return contest && identityOf(contest.jurisdiction, siruta)
}

async function fetchHistoricalPlaceIdentity(siruta: string, signal?: AbortSignal): Promise<PlaceIdentity | null> {
  // Older returns can use a SIRUTA with no current mayor race. Match that exact scope, never a successor UAT.
  const operation = 'ElectionsHistoricalPlace'
  const elections = placeElections({ siruta, countyCode: null, shape: siruta === CAPITAL ? 'capital' : 'locality' }).filter(e => e.scope === 'place')
  const historical = await graphqlQuery<unknown>(placeQuery(operation, elections, 'place { placeKey placeType sirutaCode countyCode name countyName }'),
    { place: 'uat:' + siruta }, { operationName: operation, signal, auth: 'none' })
  const results = z.record(z.string(), z.object({ place: placeJurisdictionSchema }).nullable()).parse(historical)
  for (const election of elections) {
    const found = results[election.key]
    if (found) {
      const identity = identityOf(found.place, siruta, true)
      if (identity) return identity
    }
  }
  if (elections.some(e => !(e.key in results))) throw new Error('Incomplete historical place lookup')
  return null
}

export async function fetchPlaceIdentity(siruta: string, signal?: AbortSignal): Promise<PlaceIdentity | null> {
  const current = await fetchCurrentPlaceIdentity(siruta, signal)
  return current ?? fetchHistoricalPlaceIdentity(siruta, signal)
}

const TURNOUT_FIELDS = 'turnout { measure value status issues includesDiaspora } participation { percent } race { tied issues } coverage { issues }'
/** With the contest's status wherever there is one: an annulled ballot keeps its votes and its race. */
function turnoutFields(election: PlaceElection) {
  return election.contest ? `${TURNOUT_FIELDS} contest { status }` : TURNOUT_FIELDS
}

function ballotFields(election: PlaceElection) {
  const candidate = isSingleSeatOffice(election.office) ? 'candidate { label }' : ''
  const question = election.office.startsWith('referendum:') ? 'contest { ballotQuestion }' : ''
  return `tallies(measures: ["votes"]) { measure allocationPhase value status issues ${candidate} competitor { kind label } share { percent } } ${question}`
}

async function readPlaceBatch(
  place: PlaceIdentity,
  batch: PlaceBatch,
  operation: string,
  fields: string | ((election: PlaceElection) => string),
  signal?: AbortSignal,
  includeEarlierTurnout = false,
) {
  const elections = placeElections(place).filter(election => placeBatchOf(election.key) === batch &&
    (includeEarlierTurnout || election.mayorDay !== 'general'))
  const raw = await graphqlQuery<Record<string, unknown>>(placeQuery(operation, elections, fields), placeVariables(place), { operationName: operation, signal, auth: 'none' })
  for (const election of elections) {
    if (!(election.key in raw)) throw new Error(`The read of place ${place.siruta} left out ${election.key}`)
  }
  return raw
}

/** Only the original turnout rows share the route loader's deadline with the current identity. */
export async function fetchPlaceTurnouts(place: PlaceIdentity, signal?: AbortSignal) {
  const raw = await readPlaceBatch(place, 'base', 'ElectionsPlacePageTurnout', turnoutFields, signal, true)
  return placeTurnoutsOf(placeTurnoutsResponseSchema.parse(raw))
}

const BALLOT_OPERATIONS = {
  base: 'ElectionsPlacePageBallots',
  earlier: 'ElectionsPlacePageBallotsEarlier',
  referendums: 'ElectionsPlacePageBallotsReferendums',
} as const

/** Each browser expansion reads its ballots and turnout together, independently of the other families. */
export async function fetchPlaceBallots(place: PlaceIdentity, batch: PlaceBatch, signal?: AbortSignal) {
  const fields = batch === 'base' ? ballotFields : (election: PlaceElection) => `${ballotFields(election)} ${turnoutFields(election)}`
  const raw = await readPlaceBatch(place, batch, BALLOT_OPERATIONS[batch], fields, signal)
  return {
    ballots: placeBallotsOf(placeTalliesResponseSchema.parse(raw)),
    turnouts: batch === 'base' ? undefined : placeTurnoutsOf(placeTurnoutsResponseSchema.parse(raw)),
  }
}

export type PlaceServerRead = {
  /** Null when both identity sources confirm absence. Omitted when a read failed or timed out. */
  readonly identity?: PlaceIdentity | null
  readonly turnouts?: Readonly<Record<string, PlaceTurnout | null>>
  /** The page's ballots, each with its first place alone. Omitted when none was read in time. */
  readonly leads?: Readonly<Record<string, PlaceLead | null>>
}

const BATCHES = ['base', 'earlier', 'referendums'] as const satisfies readonly PlaceBatch[]

/**
 * The ballots beside the page's own reads, one by family as the browser asks them, kept in the server process and
 * bounded: the figures move only with a new publication. A late or failed one leaves its blocks to the browser.
 */
const readKeptBallots = createKeptSideRead<Awaited<ReturnType<typeof fetchTopOfBallots>>>({ keepMs: 10 * 60_000, maxAgeMs: 60 * 60_000, maxKeys: 200 * BATCHES.length })
const ballotsRead = createBoundedRead('place-ballots', { atOnce: 3 * BATCHES.length, limitMs: 10_000 })

/** Cut to the rows the page draws before they are kept. */
async function fetchTopOfBallots(place: PlaceIdentity, batch: PlaceBatch, signal?: AbortSignal) {
  const { ballots, turnouts } = await fetchPlaceBallots(place, batch, signal)
  return { ballots: Object.fromEntries(Object.entries(ballots).map(([key, ballot]) => [key, ballot && { ...ballot, contenders: ballot.contenders.slice(0, rowsShown(key)) }])), turnouts }
}

/**
 * The current identity read shares one deadline with either the base turnout or the historical lookup. The first places
 * are read beside the turnout and waited for a moment only (`createKeptSideRead`), and never past that deadline.
 */
export async function readPlaceForSsr(siruta: string, signal: AbortSignal): Promise<PlaceServerRead> {
  const budget = deadline(signal)
  const identity = await settle('place', () => fetchCurrentPlaceIdentity(siruta, budget))
  if (identity === undefined) return {}
  if (identity === null) {
    const historical = await settle('historical-place', () => fetchHistoricalPlaceIdentity(siruta, budget))
    // If the probe fails or times out, leave the shell unindexed so the browser can retry.
    return historical === undefined ? {} : { identity: historical }
  }
  const [turnouts, ...families] = await Promise.all([
    settle('place-turnout', () => fetchPlaceTurnouts(identity, budget)),
    ...BATCHES.map((batch) => sideRead(() => readKeptBallots(`${siruta}:${batch}`, () => ballotsRead((limit) => fetchTopOfBallots(identity, batch, limit))), budget, { ms: Infinity })),
  ])
  const read = families.filter((family) => family !== undefined)
  if (read.length === 0) return { identity, ...(turnouts ? { turnouts } : {}) }
  const leads = placeLeadsOf({
    place: identity,
    ballots: Object.assign({}, ...read.map((family) => family.ballots)) as Readonly<Record<string, PlaceBallot | null>>,
    turnouts: Object.assign({}, turnouts, ...read.map((family) => family.turnouts)) as Readonly<Record<string, PlaceTurnout | null>>,
  })
  return { identity, ...(turnouts ? { turnouts } : {}), leads }
}
