import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  countyCouncilResponseSchema,
  countyMayorRacesResponseSchema,
  localMandatesResponseSchema,
  countyTurnoutResponseSchema,
  partyResultsResponseSchema,
  placeTurnoutResponseSchema,
  turnoutDaysResponseSchema,
  type CountyMayorRacesResponse,
  type PlaceTurnoutResponse,
} from '@/schemas/elections-results'
import {
  TURNOUT_OCCURRENCES,
  countyPlacesOf,
  countyTurnoutOf,
  turnoutDaysOf,
  type CountyPlaces,
  type CountyTurnout,
  type TurnoutDay,
} from '../lib/turnout'
import { LOCAL_2024, countyCouncilOf, localMandatesOf, type LocalMandates, type PhasePair } from '../lib/mandates'
import { EUROPEAN_2024, PARLIAMENT_2020, PARLIAMENT_2024, partyResultsOf, type PartyResults } from '../lib/parties'
import { countyRacesOf, type CountyRaces } from '../lib/races'

/**
 * The analysis page's reads. Each is one request, parsed and folded into
 * party lines before anything keeps it: the query cache, a server seed and
 * the page's HTML hold only the reduced figures. A request that fails throws;
 * it is never read as missing figures.
 *
 * The API has no filter by measure, so the mandates read carries every vote
 * row too (about 780 KB, 2026-11-28); the server read keeps the browser from
 * paying it on a first visit.
 */

const TALLY = 'measure allocationPhase value status issues competitor { kind actorKey label }'

const COUNTIES = (office: string) =>
  `electionResultScopes(occurrenceKey: $occurrenceKey, office: "${office}", scopeType: county, page: 1, pageSize: 100) { total hasMore items { place { countyCode } tallies { ${TALLY} } } }`

export const LOCAL_MANDATES_QUERY = /* GraphQL */ `
  query ElectionsLocalMandates($occurrenceKey: ID!) {
    mayor: electionResult(occurrenceKey: $occurrenceKey, office: "mayor", scopeKey: "national") { tallies { ${TALLY} } }
    council: electionResult(occurrenceKey: $occurrenceKey, office: "local_council", scopeKey: "national") { tallies { ${TALLY} } }
    county: electionResult(occurrenceKey: $occurrenceKey, office: "county_council", scopeKey: "national") { tallies { ${TALLY} } }
    mayorCounties: ${COUNTIES('mayor')}
    councilCounties: ${COUNTIES('local_council')}
  }
`

export const COUNTY_COUNCIL_QUERY = /* GraphQL */ `
  query ElectionsCountyCouncil($occurrenceKey: ID!, $office: String!, $scopeKey: ID!, $contestKey: ID!) {
    electionResult(occurrenceKey: $occurrenceKey, office: $office, scopeKey: $scopeKey, contestKey: $contestKey) { tallies { ${TALLY} } }
  }
`

const NATIONAL = (alias: string, occurrence: string, office: string, contest = '') =>
  `${alias}: electionResult(occurrenceKey: ${occurrence}, office: "${office}", scopeKey: "national"${contest ? `, contestKey: ${contest}` : ''}) { tallies { ${TALLY} } }`

/** The Partide view's six national results in one request (about 104 KB, 2026-11-29); the European figures live in its one contest. */
export const PARTY_RESULTS_QUERY = /* GraphQL */ `
  query ElectionsPartyResults($parliament2020: ID!, $parliament2024: ID!, $european2024: ID!, $europeanContest: ID!, $local2024: ID!) {
    ${NATIONAL('c2020', '$parliament2020', 'chamber')}
    ${NATIONAL('s2020', '$parliament2020', 'senate')}
    ${NATIONAL('c2024', '$parliament2024', 'chamber')}
    ${NATIONAL('s2024', '$parliament2024', 'senate')}
    ${NATIONAL('eu2024', '$european2024', 'european_parliament', '$europeanContest')}
    ${NATIONAL('lc2024', '$local2024', 'local_council')}
  }
`

const TURNOUT = 'turnout { measure value status issues includesDiaspora } participation { percent }'
const TURNOUT_NATIONAL = (alias: string, occurrence: string, office: string, contest: boolean) =>
  `${alias}: electionResult(occurrenceKey: "${occurrence}", office: "${office}", scopeKey: "national"${contest ? `, contestKey: "${occurrence}:${office}:national"` : ''}) { ${TURNOUT} }`
const TURNOUT_ABROAD_SCOPE = (alias: string, occurrence: string, office: string) =>
  `${alias}: electionResultScopes(occurrenceKey: "${occurrence}", office: "${office}", scopeType: diaspora, contestKey: "${occurrence}:${office}:national", page: 1, pageSize: 5) { total items { ${TURNOUT} } }`
const TURNOUT_ABROAD_CONTEST = (alias: string, occurrence: string) =>
  `${alias}: electionResult(occurrenceKey: "${occurrence}", office: "chamber", scopeKey: "diaspora", contestKey: "${occurrence}:chamber:diaspora") { ${TURNOUT} }`
const TURNOUT_COUNTIES = (alias: string, occurrence: string, office: string, contest: boolean) =>
  `${alias}: electionResultScopes(occurrenceKey: "${occurrence}", office: "${office}", scopeType: county${contest ? `, contestKey: "${occurrence}:${office}:national"` : ''}, page: 1, pageSize: 100) { total hasMore items { place { countyCode } ${TURNOUT} } }`

const O = TURNOUT_OCCURRENCES

/** Each day's national turnout and its abroad figures, in one request (about 5 KB, 2026-11-29). */
export const TURNOUT_DAYS_QUERY = /* GraphQL */ `
  query ElectionsTurnoutDays {
    ${TURNOUT_NATIONAL('c2020', O.c2020, 'chamber', false)}
    ${TURNOUT_ABROAD_CONTEST('c2020Abroad', O.c2020)}
    ${TURNOUT_NATIONAL('eu2024', O.eu2024, 'european_parliament', true)}
    ${TURNOUT_ABROAD_SCOPE('eu2024Abroad', O.eu2024, 'european_parliament')}
    ${TURNOUT_NATIONAL('lc2024', O.lc2024, 'local_council', false)}
    ${TURNOUT_NATIONAL('p2024', O.p2024, 'president', true)}
    ${TURNOUT_ABROAD_SCOPE('p2024Abroad', O.p2024, 'president')}
    ${TURNOUT_NATIONAL('c2024', O.c2024, 'chamber', false)}
    ${TURNOUT_ABROAD_CONTEST('c2024Abroad', O.c2024)}
    ${TURNOUT_NATIONAL('p2025a', O.p2025a, 'president', true)}
    ${TURNOUT_ABROAD_SCOPE('p2025aAbroad', O.p2025a, 'president')}
    ${TURNOUT_NATIONAL('p2025b', O.p2025b, 'president', true)}
    ${TURNOUT_ABROAD_SCOPE('p2025bAbroad', O.p2025b, 'president')}
  }
`

/** The counties' turnout on the five days that serve it, in one request (about 76 KB, 2026-11-29). */
export const COUNTY_TURNOUT_QUERY = /* GraphQL */ `
  query ElectionsCountyTurnout {
    ${TURNOUT_COUNTIES('eu2024', O.eu2024, 'european_parliament', true)}
    ${TURNOUT_COUNTIES('lc2024', O.lc2024, 'local_council', false)}
    ${TURNOUT_COUNTIES('p2024', O.p2024, 'president', true)}
    ${TURNOUT_COUNTIES('p2025a', O.p2025a, 'president', true)}
    ${TURNOUT_COUNTIES('p2025b', O.p2025b, 'president', true)}
  }
`

const PLACES = (alias: string, occurrence: string) =>
  `${alias}: electionResultScopes(occurrenceKey: "${occurrence}", office: "chamber", scopeType: uat, contestKey: $${alias}Contest, page: $page, pageSize: 100) { total hasMore items { place { sirutaCode name } ${TURNOUT} } }`

/** One county's localities at the Chamber, 2020 and 2024, from its own contests: a page of each per request. */
export const PLACE_TURNOUT_QUERY = /* GraphQL */ `
  query ElectionsPlaceTurnout($c2020Contest: ID!, $c2024Contest: ID!, $page: Int) {
    ${PLACES('c2020', PARLIAMENT_2020)}
    ${PLACES('c2024', PARLIAMENT_2024)}
  }
`

const RACE_SIDE = 'votes competitor { kind actorKey label }'

export const COUNTY_MAYOR_RACES_QUERY = /* GraphQL */ `
  query ElectionsCountyMayorRaces($occurrenceKey: ID!, $filter: ElectionContestsFilter, $page: Int) {
    electionContests(occurrenceKey: $occurrenceKey, filter: $filter, page: $page, pageSize: 100) {
      total hasMore
      items {
        status
        jurisdiction { sirutaCode name }
        race { competitorCount tied marginVotes marginPoints leader { ${RACE_SIDE} } runnerUp { ${RACE_SIDE} } }
      }
    }
  }
`

/** The most pages one county's mayor races can take (Suceava, the largest, has 114 races). */
const MAX_RACE_PAGES = 4

/**
 * One county's mayor races, local 2024: one request per 100 races, read one after another (never fanned out:
 * the API refuses bursts). A county with more pages than this is a read that failed, not a shorter list. The pages
 * are offset pages read one by one, so a publication landing between two of them could repeat or skip a contest:
 * the pages must add up to the first page's total, each place once, or the read fails and is tried again.
 */
export async function fetchCountyMayorRaces(county: string, signal?: AbortSignal): Promise<CountyRaces> {
  const pages: CountyMayorRacesResponse[] = []
  for (let page = 1; page <= MAX_RACE_PAGES; page += 1) {
    const data = await graphqlQuery<unknown>(
      COUNTY_MAYOR_RACES_QUERY,
      { occurrenceKey: LOCAL_2024, filter: { offices: { in: ['mayor'] }, countyCodes: { in: [county] } }, page },
      { operationName: 'ElectionsCountyMayorRaces', signal, auth: 'none' },
    )
    const parsed = countyMayorRacesResponseSchema.parse(data)
    pages.push(parsed)
    if (!parsed.electionContests.hasMore) {
      assertWholeList(pages, county)
      return countyRacesOf(pages)
    }
  }
  throw new Error(`More than ${MAX_RACE_PAGES} pages of mayor races in county ${county}`)
}

/** The pages read add up to one list: the first page's total, every place once. */
export function assertWholeList(pages: readonly CountyMayorRacesResponse[], county: string): void {
  const items = pages.flatMap((page) => page.electionContests.items)
  const total = pages[0]?.electionContests.total ?? 0
  const places = new Set(items.map((item) => item.jurisdiction.sirutaCode ?? item.jurisdiction.name))
  if (items.length !== total || places.size !== items.length || pages.some((page) => page.electionContests.total !== total)) {
    throw new Error(`The mayor races of county ${county} changed while they were read (${items.length} of ${total})`)
  }
}

export async function fetchLocalMandates(signal?: AbortSignal): Promise<LocalMandates> {
  const data = await graphqlQuery<unknown>(LOCAL_MANDATES_QUERY, { occurrenceKey: LOCAL_2024 }, { operationName: 'ElectionsLocalMandates', signal, auth: 'none' })
  return localMandatesOf(localMandatesResponseSchema.parse(data))
}

export async function fetchPartyResults(signal?: AbortSignal): Promise<PartyResults> {
  const data = await graphqlQuery<unknown>(
    PARTY_RESULTS_QUERY,
    { parliament2020: PARLIAMENT_2020, parliament2024: PARLIAMENT_2024, european2024: EUROPEAN_2024, europeanContest: `${EUROPEAN_2024}:european_parliament:national`, local2024: LOCAL_2024 },
    { operationName: 'ElectionsPartyResults', signal, auth: 'none' },
  )
  return partyResultsOf(partyResultsResponseSchema.parse(data))
}

export async function fetchTurnoutDays(signal?: AbortSignal): Promise<readonly TurnoutDay[]> {
  const data = await graphqlQuery<unknown>(TURNOUT_DAYS_QUERY, {}, { operationName: 'ElectionsTurnoutDays', signal, auth: 'none' })
  return turnoutDaysOf(turnoutDaysResponseSchema.parse(data))
}

export async function fetchCountyTurnout(signal?: AbortSignal): Promise<CountyTurnout> {
  const data = await graphqlQuery<unknown>(COUNTY_TURNOUT_QUERY, {}, { operationName: 'ElectionsCountyTurnout', signal, auth: 'none' })
  return countyTurnoutOf(countyTurnoutResponseSchema.parse(data))
}

/**
 * Each year's pages add up to one list: the same total on every page, every locality once. A year that finished
 * early answers its later pages empty, which still adds up.
 */
export function assertWholePlaces(pages: readonly PlaceTurnoutResponse[], county: string): void {
  for (const year of ['c2020', 'c2024'] as const) {
    const items = pages.flatMap((page) => page[year].items)
    const total = pages[0]?.[year].total ?? 0
    const places = new Set(items.map((item) => item.place.sirutaCode ?? item.place.name))
    if (items.length !== total || places.size !== items.length || pages.some((page) => page[year].total !== total)) {
      throw new Error(`The localities of county ${county} changed while they were read (${year}: ${items.length} of ${total})`)
    }
  }
}

/** The most pages one county's localities take at 100 a page (Suceava, the largest, has 114). */
const MAX_PLACE_PAGES = 3

/**
 * One county's localities at the Chamber, 2020 and 2024, read one page after another (never fanned out). A county
 * with more pages than this, or pages that do not add up to their total, is a read that failed.
 */
export async function fetchPlaceTurnout(county: string, signal?: AbortSignal): Promise<CountyPlaces> {
  const pages: PlaceTurnoutResponse[] = []
  for (let page = 1; page <= MAX_PLACE_PAGES; page += 1) {
    const data = await graphqlQuery<unknown>(
      PLACE_TURNOUT_QUERY,
      { c2020Contest: `${PARLIAMENT_2020}:chamber:county:${county}`, c2024Contest: `${PARLIAMENT_2024}:chamber:county:${county}`, page },
      { operationName: 'ElectionsPlaceTurnout', signal, auth: 'none' },
    )
    const parsed = placeTurnoutResponseSchema.parse(data)
    pages.push(parsed)
    if (!parsed.c2020.hasMore && !parsed.c2024.hasMore) {
      assertWholePlaces(pages, county)
      return countyPlacesOf(pages)
    }
  }
  throw new Error(`More than ${MAX_PLACE_PAGES} pages of localities in county ${county}`)
}

/** One county's council, read from its own contest: the county aggregate serves nothing for this office. */
export async function fetchCountyCouncil(county: string, signal?: AbortSignal): Promise<PhasePair> {
  const capital = county === 'B'
  const office = capital ? 'general_council' : 'county_council'
  const scopeKey = capital ? 'uat:179132' : `county:${county}`
  const data = await graphqlQuery<unknown>(
    COUNTY_COUNCIL_QUERY,
    { occurrenceKey: LOCAL_2024, office, scopeKey, contestKey: `${LOCAL_2024}:${office}:${scopeKey}` },
    { operationName: 'ElectionsCountyCouncil', signal, auth: 'none' },
  )
  return countyCouncilOf(countyCouncilResponseSchema.parse(data))
}
