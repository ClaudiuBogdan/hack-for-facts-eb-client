import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { placeIdentityResponseSchema, placeTalliesResponseSchema, placeTurnoutsResponseSchema } from '@/schemas/elections-results'
import { deadline, settle } from '../../api/elections-catalog-ssr'
import { identityContestKey, identityOf, placeBallotsOf, placeElections, placeQuery, placeTurnoutsOf, placeVariables, type PlaceBallot, type PlaceIdentity, type PlaceTurnout } from '../lib/place'

/**
 * The place page's reads. The identity is the place's own 2024 mayor contest (the Capital's general mayor's): a
 * contest the API does not have is no place (a 404). The turnout read holds no label and may be read on the server;
 * the tallies read holds the candidates' names and is read in the browser only.
 */

/**
 * The place's own contest, asked for its jurisdiction alone: the catalogue's contest read carries the race's leader
 * and runner-up, whose labels can name a person, and this read runs on the server.
 */
export const PLACE_IDENTITY_QUERY = /* GraphQL */ `
  query ElectionsPlaceIdentity($contestKey: ID!) {
    electionContest(contestKey: $contestKey) { jurisdiction { placeKey placeType sirutaCode countyCode name countyName } }
  }
`

/** The place, `null` when the API has no such place (the route answers 404). */
export async function fetchPlaceIdentity(siruta: string, signal?: AbortSignal): Promise<PlaceIdentity | null> {
  const data = await graphqlQuery<unknown>(PLACE_IDENTITY_QUERY, { contestKey: identityContestKey(siruta) }, { operationName: 'ElectionsPlaceIdentity', signal, auth: 'none' })
  const contest = placeIdentityResponseSchema.parse(data).electionContest
  return contest ? identityOf(contest.jurisdiction, siruta) : null
}

const TURNOUT_FIELDS = 'turnout { measure value status issues includesDiaspora } participation { percent } race { tied }'
const TALLY_FIELDS = 'tallies { measure allocationPhase value status issues competitor { kind actorKey label } share { percent } }'

/** Every alias the query asked must answer, if only `null`: an alias left out is a broken read. */
function assertWhole(place: PlaceIdentity, data: Readonly<Record<string, unknown>>) {
  for (const election of placeElections(place)) if (!(election.key in data)) throw new Error(`The read of place ${place.siruta} left out ${election.key}`)
}

export async function fetchPlaceTurnouts(place: PlaceIdentity, signal?: AbortSignal): Promise<Readonly<Record<string, PlaceTurnout | null>>> {
  const data = await graphqlQuery<unknown>(placeQuery('ElectionsPlacePageTurnout', placeElections(place), TURNOUT_FIELDS), placeVariables(place), { operationName: 'ElectionsPlacePageTurnout', signal, auth: 'none' })
  const parsed = placeTurnoutsResponseSchema.parse(data)
  assertWhole(place, parsed)
  return placeTurnoutsOf(parsed)
}

export async function fetchPlaceBallots(place: PlaceIdentity, signal?: AbortSignal): Promise<Readonly<Record<string, PlaceBallot | null>>> {
  const data = await graphqlQuery<unknown>(placeQuery('ElectionsPlacePageBallots', placeElections(place), TALLY_FIELDS), placeVariables(place), { operationName: 'ElectionsPlacePageBallots', signal, auth: 'none' })
  const parsed = placeTalliesResponseSchema.parse(data)
  assertWhole(place, parsed)
  return placeBallotsOf(parsed)
}

export type PlaceServerRead = {
  /** `null`: the API has no such place; absent: the read failed or ran past the deadline. */
  readonly identity?: PlaceIdentity | null
  readonly turnouts?: Readonly<Record<string, PlaceTurnout | null>>
}

/** The route loader's server read: the place, then its turnout, within one short deadline. Nothing here names a person. */
export async function readPlaceForSsr(siruta: string, signal: AbortSignal): Promise<PlaceServerRead> {
  const budget = deadline(signal)
  const identity = await settle('place', () => fetchPlaceIdentity(siruta, budget))
  if (!identity) return identity === null ? { identity: null } : {}
  const turnouts = await settle('place-turnout', () => fetchPlaceTurnouts(identity, budget))
  return { identity, ...(turnouts ? { turnouts } : {}) }
}
