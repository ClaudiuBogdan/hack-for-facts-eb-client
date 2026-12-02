import { mayorTableSchema, type MayorTable } from '@/schemas/election-uat-table'
import type { MayoraltyPair } from '@/schemas/elections-search'
import { compareMayoralties, mayoraltyEditions } from '../lib/mayoralties'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  chamberCountiesResponseSchema,
  presidentCountiesResponseSchema,
  referendumCountiesResponseSchema,
  referendumsResponseSchema,
  chamberPlacesResponseSchema,
  scopeCountiesResponseSchema,
  type ChamberPlacesResponse,
  countyCouncilResponseSchema,
  countyMayorRacesResponseSchema,
  localMandatesResponseSchema,
  partyHistoryResponseSchema,
  partyResultsResponseSchema,
  placeTurnoutResponseSchema,
  presidentResponseSchema,
  type CountyMayorRacesResponse,
  type PlaceTurnoutResponse,
  type ReferendumsResponse,
} from '@/schemas/elections-results'
import { ELECTIONS_REFERENDUMS, type ElectionsReferendumKey } from '@/schemas/elections-search'
import {
  COUNTY_DAYS,
  TURNOUT_DAY_SPECS,
  countyTurnoutResponseSchema,
  turnoutDaysResponseSchema,
  countyPlacesOf,
  countyTurnoutOf,
  turnoutDaysOf,
  type CountyPlaces,
  type CountyTurnout,
  type TurnoutDay,
} from '../lib/turnout'
import type { TurnoutFamily } from '../lib/turnout-days'
import { LOCAL_2024, countyCouncilOf, localMandatesOf, type LocalMandates, type PhasePair } from '../lib/mandates'
import { EUROPEAN_2024, HISTORY_DAYS, PARLIAMENT_2020, PARLIAMENT_2024, partyHistoryOf, partyResultsOf, type PartyHistory, type PartyResults } from '../lib/parties'
import { PRESIDENT_2025_ROUNDS, president2025Of, type President2025 } from '../lib/president'
import { countyRacesOf, type CountyRaces } from '../lib/races'
import {
  MAP_BALLOT_OCCURRENCE,
  chamberCountiesOf,
  chamberPlacesOf,
  isChamberBallot,
  isCountyCouncilBallot,
  presidentMapOf,
  scopeCountiesOf,
  type MapCounties,
  type PartyBallot,
  type PlaceLines,
  type PresidentBallot,
  type PresidentMap,
} from '../lib/party-map'
import { REFERENDUM_QUESTIONS, referendumContestKey, referendumCountiesOf, referendumOffice } from '../lib/referendums'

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

const SHARE = 'share { percent denominator }'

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
  `${alias}: electionResult(occurrenceKey: ${occurrence}, office: "${office}", scopeKey: "national"${contest ? `, contestKey: ${contest}` : ''}) { tallies { ${TALLY} ${SHARE} } }`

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

/**
 * The Partide view's history in one request (owner, 29 November 2026): the Chamber and the Senate 1992–2016, the
 * European Parliament 2007–2019 (its one national contest). 18 aliases, well under the API's 50.
 */
export const PARTY_HISTORY_QUERY = /* GraphQL */ `
  query ElectionsPartyHistory {
    ${(['chamber', 'senate'] as const)
      .flatMap((office) => HISTORY_DAYS[office].map(([year, date]) => NATIONAL(`${office === 'chamber' ? 'c' : 's'}${year}`, `"ro:parliamentary:${year}:${date}"`, office)))
      .join('\n    ')}
    ${HISTORY_DAYS.european.map(([year, date]) => NATIONAL(`eu${year}`, `"ro:european:${year}:${date}"`, 'european_parliament', `"ro:european:${year}:${date}:european_parliament:national"`)).join('\n    ')}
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

/** The kinds of election the days read is split by, each its own request. */
const DAY_READS: readonly { readonly family: TurnoutFamily; readonly operation: string }[] = [
  { family: 'presidential', operation: 'ElectionsTurnoutDaysPresidential' },
  { family: 'european', operation: 'ElectionsTurnoutDaysEuropean' },
  { family: 'parliamentary', operation: 'ElectionsTurnoutDaysParliamentary' },
  { family: 'local', operation: 'ElectionsTurnoutDaysLocal' },
]

/**
 * One kind of election's national ballot days 1990–2025 and their votes abroad (owner, 29 November 2026: history).
 * The API takes at most 50 aliases and 500 fields a request, so the days are read a kind at a time (the presidential
 * rounds, the largest, are 36 aliases); a diaspora contest is asked only where the Chamber has one, since an unknown
 * contest fails the whole request.
 */
export const turnoutDaysQuery = (family: TurnoutFamily, operation: string) => /* GraphQL */ `
  query ${operation} {
    ${TURNOUT_DAY_SPECS.filter((spec) => spec.family === family)
      .flatMap((spec) => [
        TURNOUT_NATIONAL(spec.key, spec.occurrence, spec.office, spec.contest),
        ...(spec.abroad === 'scope' ? [TURNOUT_ABROAD_SCOPE(`${spec.key}Abroad`, spec.occurrence, spec.office)] : spec.abroad === 'contest' ? [TURNOUT_ABROAD_CONTEST(`${spec.key}Abroad`, spec.occurrence)] : []),
      ])
      .join('\n    ')}
  }
`

/** The counties of every day the county maps draw, in one request. */
export const COUNTY_TURNOUT_QUERY = /* GraphQL */ `
  query ElectionsCountyTurnout {
    ${TURNOUT_DAY_SPECS.filter((spec) => spec.counties)
      .map((spec) => TURNOUT_COUNTIES(spec.key, spec.occurrence, spec.office, spec.contest))
      .join('\n    ')}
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
export async function fetchCountyMayorRaces(county: string, occurrence: string = LOCAL_2024, signal?: AbortSignal): Promise<CountyRaces> {
  const pages: CountyMayorRacesResponse[] = []
  for (let page = 1; page <= MAX_RACE_PAGES; page += 1) {
    const data = await graphqlQuery<unknown>(
      COUNTY_MAYOR_RACES_QUERY,
      { occurrenceKey: occurrence, filter: { offices: { in: ['mayor'] }, countyCodes: { in: [county] } }, page },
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

export async function fetchPartyHistory(signal?: AbortSignal): Promise<PartyHistory> {
  const data = await graphqlQuery<unknown>(PARTY_HISTORY_QUERY, {}, { operationName: 'ElectionsPartyHistory', signal, auth: 'none' })
  return partyHistoryOf(partyHistoryResponseSchema.parse(data))
}

/** Every ballot day, a kind of election per request, one request after another (never fanned out). */
export async function fetchTurnoutDays(signal?: AbortSignal): Promise<readonly TurnoutDay[]> {
  const raw: Record<string, unknown> = {}
  for (const { family, operation } of DAY_READS) {
    const data = await graphqlQuery<Record<string, unknown>>(turnoutDaysQuery(family, operation), {}, { operationName: operation, signal, auth: 'none' })
    Object.assign(raw, data)
  }
  return turnoutDaysOf(turnoutDaysResponseSchema.parse(raw))
}

export async function fetchCountyTurnout(signal?: AbortSignal): Promise<CountyTurnout> {
  const data = await graphqlQuery<unknown>(COUNTY_TURNOUT_QUERY, {}, { operationName: 'ElectionsCountyTurnout', signal, auth: 'none' })
  const parsed = countyTurnoutResponseSchema.parse(data)
  // Each day's counties in one page, each once: a short or repeated list would show a county as having no rate.
  for (const day of COUNTY_DAYS) {
    const { items, total, hasMore } = parsed[day]
    if (hasMore || items.length !== total || new Set(items.map((item) => item.place.countyCode)).size !== items.length) {
      throw new Error(`The county turnout for ${day} is not whole (${items.length} of ${total})`)
    }
  }
  return countyTurnoutOf(parsed)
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

/** The map's tallies: no issue codes, which the map does not use (the Chamber by county is about 250 KB without them). */
const MAP_TALLY = `measure allocationPhase value status competitor { kind actorKey label } ${SHARE}`

/** The 41 counties and Bucharest, by the code their contests carry. */
const COUNTY_CODES = ['AB', 'AR', 'AG', 'BC', 'BH', 'BN', 'BT', 'BV', 'BR', 'B', 'BZ', 'CS', 'CL', 'CJ', 'CT', 'CV', 'DB', 'DJ', 'GL', 'GR', 'GJ', 'HR', 'HD', 'IL', 'IS', 'IF', 'MM', 'MH', 'MS', 'NT', 'OT', 'PH', 'SM', 'SJ', 'SB', 'SV', 'TR', 'TM', 'TL', 'VS', 'VL', 'VN'] as const

/**
 * The Chamber by county: each county is its own contest (no county aggregate, server ask S8), so one request asks all
 * 42, aliased by code; the occurrence is the one variable, so each year is its own read.
 */
export const chamberCountiesQuery = (occurrence: string) => /* GraphQL */ `
  fragment CountyVotes on ElectionResult { tallies { ${MAP_TALLY} } }
  query ElectionsChamberCounties($occurrenceKey: ID!) {
    n: electionResult(occurrenceKey: $occurrenceKey, office: "chamber", scopeKey: "national") { ...CountyVotes }
    ${COUNTY_CODES.map((code) => `c_${code}: electionResult(occurrenceKey: $occurrenceKey, office: "chamber", scopeKey: "county:${code}", contestKey: "${occurrence}:chamber:county:${code}") { ...CountyVotes }`).join('\n    ')}
  }
`

/**
 * A year's county councils: each county's council is its own contest, București's is the General Council (served at
 * `uat:179132`, read as `c_B`), so one request asks all 42, aliased by code, as the Chamber's read does.
 */
export const countyCouncilCountiesQuery = (occurrence: string) => /* GraphQL */ `
  fragment CountyVotes on ElectionResult { tallies { ${MAP_TALLY} } }
  query ElectionsCountyCouncilCounties($occurrenceKey: ID!) {
    n: electionResult(occurrenceKey: $occurrenceKey, office: "county_council", scopeKey: "national") { ...CountyVotes }
    ${COUNTY_CODES.map((code) =>
      code === 'B'
        ? `c_B: electionResult(occurrenceKey: $occurrenceKey, office: "general_council", scopeKey: "uat:179132", contestKey: "${occurrence}:general_council:uat:179132") { ...CountyVotes }`
        : `c_${code}: electionResult(occurrenceKey: $occurrenceKey, office: "county_council", scopeKey: "county:${code}", contestKey: "${occurrence}:county_council:county:${code}") { ...CountyVotes }`,
    ).join('\n    ')}
  }
`

/** A presidential round by county and its national result, both inside the national contest: one request. */
export const PRESIDENT_COUNTIES_QUERY = /* GraphQL */ `
  query ElectionsPresidentCounties($occurrenceKey: ID!, $contestKey: ID!) {
    counties: electionResultScopes(occurrenceKey: $occurrenceKey, office: "president", scopeType: county, contestKey: $contestKey, page: 1, pageSize: 100) {
      total hasMore items { place { countyCode } tallies { ${MAP_TALLY} } }
    }
    n: electionResult(occurrenceKey: $occurrenceKey, office: "president", scopeKey: "national", contestKey: $contestKey) { tallies { ${MAP_TALLY} } }
  }
`

/** An election's county scopes in one page: the European one inside its national contest, the local councils' aggregate. */
export const SCOPE_COUNTIES_QUERY = /* GraphQL */ `
  query ElectionsScopeCounties($occurrenceKey: ID!, $office: String!, $contestKey: ID) {
    n: electionResult(occurrenceKey: $occurrenceKey, office: $office, scopeKey: "national", contestKey: $contestKey) { tallies { ${MAP_TALLY} } }
    counties: electionResultScopes(occurrenceKey: $occurrenceKey, office: $office, scopeType: county, contestKey: $contestKey, page: 1, pageSize: 100) {
      total hasMore items { place { countyCode } tallies { ${MAP_TALLY} } }
    }
  }
`

/** A county's localities at the Chamber 2024, a page at a time. */
export const CHAMBER_PLACES_QUERY = /* GraphQL */ `
  query ElectionsChamberPlaces($occurrenceKey: ID!, $contestKey: ID!, $page: Int) {
    places: electionResultScopes(occurrenceKey: $occurrenceKey, office: "chamber", scopeType: uat, contestKey: $contestKey, page: $page, pageSize: 100) {
      total hasMore items { place { sirutaCode name } tallies { ${MAP_TALLY} } }
    }
  }
`

/** One election's votes by county, folded into party lines. */
export async function fetchMapCounties(ballot: PartyBallot, signal?: AbortSignal): Promise<MapCounties> {
  const occurrence = MAP_BALLOT_OCCURRENCE[ballot]
  if (isChamberBallot(ballot) || isCountyCouncilBallot(ballot)) {
    const chamber = isChamberBallot(ballot)
    const data = await graphqlQuery<unknown>(chamber ? chamberCountiesQuery(occurrence) : countyCouncilCountiesQuery(occurrence), { occurrenceKey: occurrence }, {
      operationName: chamber ? 'ElectionsChamberCounties' : 'ElectionsCountyCouncilCounties',
      signal,
      auth: 'none',
    })
    const parsed = chamberCountiesResponseSchema.parse(data)
    // Every county asked must answer, if only `null` (a contest that serves nothing): an alias left out is a broken read.
    if (COUNTY_CODES.some((code) => !(`c_${code}` in parsed))) throw new Error(`The county contests read for ${ballot} left out a county`)
    return chamberCountiesOf(ballot, parsed)
  }
  const variables =
    ballot === 'lc2024'
      ? { occurrenceKey: occurrence, office: 'local_council' }
      : { occurrenceKey: occurrence, office: 'european_parliament', contestKey: `${occurrence}:european_parliament:national` }
  const data = await graphqlQuery<unknown>(SCOPE_COUNTIES_QUERY, variables, { operationName: 'ElectionsScopeCounties', signal, auth: 'none' })
  const parsed = scopeCountiesResponseSchema.parse(data)
  // One page holds every county; a second page would be a read that changed shape, not fewer counties.
  const codes = new Set(parsed.counties.items.map((item) => item.place.countyCode))
  if (parsed.counties.hasMore || parsed.counties.items.length !== parsed.counties.total || codes.size !== parsed.counties.items.length) throw new Error(`The county read for ${ballot} is not whole (${parsed.counties.items.length} of ${parsed.counties.total})`)
  return scopeCountiesOf(ballot, parsed)
}

const REFERENDUM_TALLY = 'tallies { measure value status share { percent } competitor { kind label } } turnout { measure value status issues includesDiaspora } participation { percent }'

/** Every national referendum question's wording and national result, in one request (20 aliases). */
export const REFERENDUMS_QUERY = /* GraphQL */ `
  query ElectionsReferendums {
    ${ELECTIONS_REFERENDUMS.flatMap((key) => {
      const { occurrence } = REFERENDUM_QUESTIONS[key]
      const contest = referendumContestKey(key)
      return [
        `c_${key}: electionContest(contestKey: "${contest}") { ballotQuestion }`,
        `n_${key}: electionResult(occurrenceKey: "${occurrence}", office: "${referendumOffice(key)}", scopeKey: "national", contestKey: "${contest}") { ${REFERENDUM_TALLY} }`,
      ]
    }).join('\n    ')}
  }
`

/** One referendum question's counties, inside its national contest, on one page. */
export const REFERENDUM_COUNTIES_QUERY = /* GraphQL */ `
  query ElectionsReferendumCounties($occurrenceKey: ID!, $office: String!, $contestKey: ID!) {
    counties: electionResultScopes(occurrenceKey: $occurrenceKey, office: $office, scopeType: county, contestKey: $contestKey, page: 1, pageSize: 100) {
      total hasMore items { place { countyCode } ${REFERENDUM_TALLY} }
    }
  }
`

export async function fetchReferendums(signal?: AbortSignal): Promise<ReferendumsResponse> {
  const data = await graphqlQuery<unknown>(REFERENDUMS_QUERY, {}, { operationName: 'ElectionsReferendums', signal, auth: 'none' })
  return referendumsResponseSchema.parse(data)
}

export async function fetchReferendumCounties(key: ElectionsReferendumKey, signal?: AbortSignal): Promise<ReturnType<typeof referendumCountiesOf>> {
  const { occurrence } = REFERENDUM_QUESTIONS[key]
  const data = await graphqlQuery<unknown>(REFERENDUM_COUNTIES_QUERY, { occurrenceKey: occurrence, office: referendumOffice(key), contestKey: referendumContestKey(key) }, { operationName: 'ElectionsReferendumCounties', signal, auth: 'none' })
  const parsed = referendumCountiesResponseSchema.parse(data)
  const codes = new Set(parsed.counties.items.map((item) => item.place.countyCode))
  if (parsed.counties.hasMore || parsed.counties.items.length !== parsed.counties.total || codes.size !== parsed.counties.items.length) throw new Error(`The county read for ${key} is not whole (${parsed.counties.items.length} of ${parsed.counties.total})`)
  return referendumCountiesOf(parsed)
}

/** A presidential round by county, by candidate (the browser's read: the labels name independents). */
export async function fetchPresidentMap(ballot: PresidentBallot, signal?: AbortSignal): Promise<PresidentMap> {
  const occurrence = MAP_BALLOT_OCCURRENCE[ballot]
  const data = await graphqlQuery<unknown>(PRESIDENT_COUNTIES_QUERY, { occurrenceKey: occurrence, contestKey: `${occurrence}:president:national` }, { operationName: 'ElectionsPresidentCounties', signal, auth: 'none' })
  const parsed = presidentCountiesResponseSchema.parse(data)
  const codes = new Set(parsed.counties.items.map((item) => item.place.countyCode))
  if (parsed.counties.hasMore || parsed.counties.items.length !== parsed.counties.total || codes.size !== parsed.counties.items.length) throw new Error(`The county read for ${ballot} is not whole (${parsed.counties.items.length} of ${parsed.counties.total})`)
  return presidentMapOf(ballot, parsed)
}

/**
 * One county's localities at the Chamber 2024, one page after another (never fanned out). The pages must add up to
 * the first page's total, each locality once, or the read fails and is tried again.
 */
export async function fetchChamberPlaces(county: string, signal?: AbortSignal): Promise<readonly PlaceLines[]> {
  const pages: ChamberPlacesResponse[] = []
  for (let page = 1; page <= MAX_PLACE_PAGES; page += 1) {
    const data = await graphqlQuery<unknown>(
      CHAMBER_PLACES_QUERY,
      { occurrenceKey: PARLIAMENT_2024, contestKey: `${PARLIAMENT_2024}:chamber:county:${county}`, page },
      { operationName: 'ElectionsChamberPlaces', signal, auth: 'none' },
    )
    const parsed = chamberPlacesResponseSchema.parse(data)
    pages.push(parsed)
    if (!parsed.places.hasMore) {
      const items = pages.flatMap((each) => each.places.items)
      const total = pages[0]?.places.total ?? 0
      const codes = new Set(items.map((item) => item.place.sirutaCode ?? item.place.name))
      if (items.length !== total || codes.size !== items.length || pages.some((each) => each.places.total !== total)) {
        throw new Error(`The localities of county ${county} changed while they were read (${items.length} of ${total})`)
      }
      return chamberPlacesOf(pages)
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

/** The president's 2025 rounds nationally and the second round by county, in one request (three aliases). */
export const PRESIDENT_QUERY = /* GraphQL */ `
  query ElectionsPresident($round1: ID!, $round2: ID!, $contest1: ID!, $contest2: ID!) {
    r1: electionResult(occurrenceKey: $round1, office: "president", scopeKey: "national", contestKey: $contest1) { tallies { ${TALLY} ${SHARE} } }
    r2: electionResult(occurrenceKey: $round2, office: "president", scopeKey: "national", contestKey: $contest2) { tallies { ${TALLY} ${SHARE} } }
    counties: electionResultScopes(occurrenceKey: $round2, office: "president", scopeType: county, contestKey: $contest2, page: 1, pageSize: 100) {
      total hasMore items { place { countyCode } tallies { ${MAP_TALLY} } }
    }
  }
`

/** The front door's president band and map: names as on the ballot, so read in the browser alone. */
export async function fetchPresident2025(signal?: AbortSignal): Promise<President2025> {
  const [round1, round2] = PRESIDENT_2025_ROUNDS
  const data = await graphqlQuery<unknown>(
    PRESIDENT_QUERY,
    { round1, round2, contest1: `${round1}:president:national`, contest2: `${round2}:president:national` },
    { operationName: 'ElectionsPresident', signal, auth: 'none' },
  )
  const parsed = presidentResponseSchema.parse(data)
  // One page holds every county, each once: a short or repeated list would leave a county blank on the map.
  const codes = new Set(parsed.counties.items.map((item) => item.place.countyCode))
  if (parsed.counties.hasMore || parsed.counties.items.length !== parsed.counties.total || codes.size !== parsed.counties.items.length) {
    throw new Error(`The president's county read is not whole (${parsed.counties.items.length} of ${parsed.counties.total})`)
  }
  return president2025Of(parsed)
}

const MAYOR_QUALITY = 'column status completeness finality coverageState issues'
const MAYOR_COLUMNS = `publicationId occurrenceKey office requestedCountyCode unmatched { count placeKeys }
  siruta name countyCode leader tied awarded competitors { kind actorKey label }
  qualityDefaults { ${MAYOR_QUALITY} } qualityExceptions { placeIndex quality { ${MAYOR_QUALITY} } }`

async function fetchMayoraltyEdition(dates: readonly string[], county: string | undefined, signal?: AbortSignal): Promise<MayorTable[]> {
  if (dates.length > 4) throw new Error('Too many UAT table aliases in one operation')
  const variables: Record<string, string | null> = { county: county ?? null }
  const parameters = ['$county: String']
  const fields = dates.map((date, i) => {
    variables[`day${i}`] = date
    parameters.push(`$day${i}: ID!`)
    return `d${i}: electionUatTable(occurrenceKey: $day${i}, office: "mayor", countyCode: $county) { ${MAYOR_COLUMNS} }`
  })
  const data = await graphqlQuery<Record<string, unknown>>(
    `query ElectionsMayoralties(${parameters.join(', ')}) { ${fields.join('\n')} }`, variables, { operationName: 'ElectionsMayoralties', signal, auth: 'none' },
  )
  const edition = dates.map((date, i) => {
    const table = mayorTableSchema.parse(data[`d${i}`])
    if (table.occurrenceKey !== date || table.office !== 'mayor' || table.requestedCountyCode !== (county ?? null)
      || (county !== undefined && table.countyCode.some((code) => code !== county))) throw new Error('Unexpected mayoralty table scope')
    return table
  })
  if (new Set(edition.map((table) => table.publicationId)).size !== 1) throw new Error('Mayoralty publication changed during the read')
  return edition
}

/** One edition per operation (two to four ballot dates). Both sections share the completed comparison. */
export async function fetchMayoralties(pair: MayoraltyPair, county: string | undefined, signal?: AbortSignal) {
  const [before, after] = mayoraltyEditions(pair)
  if (!before || !after) return null
  const earlier = await fetchMayoraltyEdition(before, county, signal)
  const later = await fetchMayoraltyEdition(after, county, signal)
  return compareMayoralties(earlier, later)
}
