import { z } from 'zod'
import { ELECTION_ALLOCATION_PHASES, ELECTION_COMPETITOR_KINDS, ELECTION_STATUSES } from './elections-catalog'

/**
 * The analysis page's reads as the API serves them (server
 * `src/modules/elections/shell/graphql/schema.ts`): the tallies of one place,
 * an office aggregate or a contest, and the places of one type. Only what the
 * page folds into party lines is read. The competitor's actor key ties a
 * party across places; an independent's key and label spell a person's name,
 * and the reducer drops both at once, so neither is kept past the parse.
 *
 * Counts come as decimal strings; a missing figure has no row.
 */

export const electionResultTallySchema = z.object({
  measure: z.string(),
  allocationPhase: z.enum(ELECTION_ALLOCATION_PHASES),
  share: z.object({ percent: z.string(), denominator: z.string().regex(/^\d+$/u) }).nullish(),
  value: z.string().regex(/^\d+$/u),
  status: z.string(),
  issues: z.array(z.string()),
  competitor: z.object({
    kind: z.enum(ELECTION_COMPETITOR_KINDS),
    actorKey: z.string().nullable(),
    label: z.string(),
  }),
})
export type ElectionResultTally = z.infer<typeof electionResultTallySchema>

const talliesSchema = z.object({ tallies: z.array(electionResultTallySchema) })

const scopesSchema = z.object({
  total: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(z.object({ place: z.object({ countyCode: z.string().nullable() }), tallies: z.array(electionResultTallySchema) })),
})

/** The local elections' mandates: three national aggregates and the mayors' and councillors' counties. `null`: no figures there. */
export const localMandatesResponseSchema = z.object({
  mayor: talliesSchema.nullable(),
  council: talliesSchema.nullable(),
  county: talliesSchema.nullable(),
  mayorCounties: scopesSchema,
  councilCounties: scopesSchema,
})
export type LocalMandatesResponse = z.infer<typeof localMandatesResponseSchema>

const raceSideSchema = z.object({
  votes: z.string().regex(/^\d+$/u),
  competitor: electionResultTallySchema.shape.competitor,
})

/** One page of a county's mayor races: each contest's place and its race (the two most voted, the gap, how many ran). */
export const countyMayorRacesResponseSchema = z.object({
  electionContests: z.object({
    total: z.number().int(),
    hasMore: z.boolean(),
    items: z.array(
      z.object({
        status: z.enum(ELECTION_STATUSES),
        jurisdiction: z.object({ sirutaCode: z.string().nullable(), name: z.string() }),
        race: z
          .object({
            competitorCount: z.number().int(),
            tied: z.boolean(),
            marginVotes: z.string().nullable(),
            marginPoints: z.string().nullable(),
            leader: raceSideSchema,
            runnerUp: raceSideSchema.nullable(),
          })
          .nullable(),
      }),
    ),
  }),
})
export type CountyMayorRacesResponse = z.infer<typeof countyMayorRacesResponseSchema>

/**
 * The Partide view's six national results: the Chamber and the Senate in 2020 and 2024 (office aggregates), the
 * European Parliament in 2024 (its one national contest) and the local councils in 2024. `null`: not served.
 */
export const partyResultsResponseSchema = z.object({
  c2020: talliesSchema.nullable(),
  s2020: talliesSchema.nullable(),
  c2024: talliesSchema.nullable(),
  s2024: talliesSchema.nullable(),
  eu2024: talliesSchema.nullable(),
  lc2024: talliesSchema.nullable(),
})
export type PartyResultsResponse = z.infer<typeof partyResultsResponseSchema>

/**
 * The Prezență view's reads: turnout counts (registered, voted, valid, invalid, blank) with their quality and whether
 * each counts abroad, and the rate where the API serves it (`participation`, a decimal string). `null`: not served.
 */
export const turnoutRowSchema = z.object({
  measure: z.string(),
  value: z.string().regex(/^\d+$/u),
  status: z.string(),
  issues: z.array(z.string()),
  /** Whether the count takes in the votes or rolls abroad; `null` where the source does not say. */
  includesDiaspora: z.boolean().nullable(),
})
/** One place's turnout: its counts and the rate the API serves, if any. */
export const turnoutSchema = z.object({ turnout: z.array(turnoutRowSchema), participation: z.object({ percent: z.string().nullable() }).nullable() })
/** A contest's diaspora scopes. */
export const turnoutScopesSchema = z.object({ total: z.number().int(), items: z.array(turnoutSchema) })

/**
 * The Prezență view's days read in one request: each day's national result under its key (`null`: not served), and
 * its votes abroad under `<key>Abroad` (a diaspora scope list or the Chamber's diaspora contest). The keys come from
 * the view's list of days (`src/features/elections/analytics/lib/turnout-days.ts`), so the read and its schema are
 * built from it.
 */
export type TurnoutDaysResponse = Readonly<Record<string, z.infer<typeof turnoutSchema> | z.infer<typeof turnoutScopesSchema> | null>>

/** One day's counties, all on one page. */
export const countyTurnoutSchema = z.object({
  total: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(turnoutSchema.extend({ place: z.object({ countyCode: z.string().nullable() }) })),
})
/** The counties of every day the county maps draw, each under its day's key. */
export type CountyTurnoutResponse = Readonly<Record<string, z.infer<typeof countyTurnoutSchema>>>

const placeTurnoutSchema = z.object({
  total: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(turnoutSchema.extend({ place: z.object({ sirutaCode: z.string().nullable(), name: z.string() }) })),
})

/** One page of a county's localities at the Chamber, 2020 and 2024, from the county's own contest. */
export const placeTurnoutResponseSchema = z.object({ c2020: placeTurnoutSchema, c2024: placeTurnoutSchema })
export type PlaceTurnoutResponse = z.infer<typeof placeTurnoutResponseSchema>

/**
 * The Partide view's history (owner, 29 November 2026): the Chamber and the Senate 1992–2016 (office aggregates) and the
 * European Parliament 2007–2019 (its one national contest), each under `<office><year>`; `null`: not served.
 */
export const PARTY_HISTORY_KEYS = ['c1992', 'c1996', 'c2000', 'c2004', 'c2008', 'c2012', 'c2016', 's1992', 's1996', 's2000', 's2004', 's2008', 's2012', 's2016', 'eu2007', 'eu2009', 'eu2014', 'eu2019'] as const
export type PartyHistoryKey = (typeof PARTY_HISTORY_KEYS)[number]
export const partyHistoryResponseSchema = z.object(Object.fromEntries(PARTY_HISTORY_KEYS.map((key) => [key, talliesSchema.nullable()])) as Record<PartyHistoryKey, ReturnType<typeof talliesSchema.nullable>>)
export type PartyHistoryResponse = z.infer<typeof partyHistoryResponseSchema>

/**
 * Hartă reads constituency votes and county council votes from aliased jurisdiction results.
 * Map queries omit issue codes from tallies.
 */
const mapTallySchema = electionResultTallySchema.extend({ issues: z.array(z.string()).default([]) })
const mapTalliesSchema = z.object({ tallies: z.array(mapTallySchema) })

/** County councils and parliamentary constituencies: one alias per county contest (`c_AB` … `c_B`); `null` where the contest serves nothing. */
export const chamberCountiesResponseSchema = z.record(z.string().regex(/^(?:c_[A-Z]{1,2}|n)$/u), mapTalliesSchema.nullable())
export type ChamberCountiesResponse = z.infer<typeof chamberCountiesResponseSchema>

/** An election's county scopes, all on one page (42 counties at most). */
export const scopeCountiesResponseSchema = z.object({
  n: mapTalliesSchema.nullish(),
  counties: z.object({
    total: z.number().int(),
    hasMore: z.boolean(),
    items: z.array(z.object({ place: z.object({ countyCode: z.string().nullable() }), tallies: z.array(mapTallySchema) })),
  }),
})
export type ScopeCountiesResponse = z.infer<typeof scopeCountiesResponseSchema>

/**
 * A presidential round by county, with its national result (`n`) in the same request: the candidates' order is the
 * national one (votes abroad included). The labels name independents: the browser's read only.
 */
export const presidentCountiesResponseSchema = scopeCountiesResponseSchema.extend({ n: mapTalliesSchema.nullable() })
export type PresidentCountiesResponse = z.infer<typeof presidentCountiesResponseSchema>

/**
 * The referendums (owner, 1 December 2026): a ballot option's votes and the API's share of them, and the counts of who
 * voted and who is on the lists. No person is named anywhere in these reads.
 */
const referendumTallySchema = z.object({
  measure: z.string(),
  value: z.string().regex(/^\d+$/u),
  status: z.string(),
  share: z.object({ percent: z.string().nullable() }).nullable(),
  competitor: z.object({ kind: z.string(), label: z.string() }),
})
const referendumResultSchema = turnoutSchema.extend({ tallies: z.array(referendumTallySchema) })
/** Every question in one request: its wording (`c_<key>`) and its national result (`n_<key>`); `null` where not served. */
export const referendumsResponseSchema = z.record(
  z.string().regex(/^[cn]_r\d{4}[ab]?$/u),
  z.object({ ballotQuestion: z.string().nullish(), tallies: z.array(referendumTallySchema).optional(), turnout: z.array(turnoutRowSchema).optional(), participation: turnoutSchema.shape.participation.optional() }).nullable(),
)
export type ReferendumsResponse = z.infer<typeof referendumsResponseSchema>
export type ReferendumResult = z.infer<typeof referendumResultSchema>
/** One question's counties, all on one page. */
export const referendumCountiesResponseSchema = z.object({
  counties: z.object({ total: z.number().int(), hasMore: z.boolean(), items: z.array(referendumResultSchema.extend({ place: z.object({ countyCode: z.string().nullable() }) })) }),
})
export type ReferendumCountiesResponse = z.infer<typeof referendumCountiesResponseSchema>

/** The place page's identity: its own contest's jurisdiction, and nothing of the contest that could name a person. */
export const placeJurisdictionSchema = z.object({
  placeKey: z.string(),
  placeType: z.string(),
  sirutaCode: z.string().nullable(),
  countyCode: z.string().nullable(),
  name: z.string().nullable(),
  countyName: z.string().nullable(),
})
export const placeIdentityResponseSchema = z.object({
  electionContest: z
    .object({
      jurisdiction: placeJurisdictionSchema,
    })
    .nullable(),
})
export type PlaceJurisdiction = NonNullable<z.infer<typeof placeIdentityResponseSchema>['electionContest']>['jurisdiction']

/** A place's elections, one alias each: its turnout and race (name-free), the server's read. */
const placeElectionTurnoutSchema = turnoutSchema.extend({
  contest: z.object({ status: z.string().optional() }).nullish(),
  race: z.object({ tied: z.boolean(), issues: z.array(z.string()).optional() }).nullable(),
  coverage: z.array(z.object({ issues: z.array(z.string()) })).optional(),
})
export const placeTurnoutsResponseSchema = z.record(z.string().regex(/^[a-zA-Z0-9]+$/u), placeElectionTurnoutSchema.nullable())
export type PlaceTurnoutsResponse = z.infer<typeof placeTurnoutsResponseSchema>

/**
 * A place's elections, one alias each: the vote rows, with the candidates' and lists' labels (names: the browser's
 * read only) and each row's share of the place's valid votes as the API computes it (`null` where it does not).
 */
const placeTallySchema = electionResultTallySchema.extend({
  competitor: electionResultTallySchema.shape.competitor.omit({ actorKey: true }),
  candidate: z.object({ label: z.string() }).nullish(),
  share: z.object({ percent: z.string().nullable() }).nullable(),
})
export const placeTalliesResponseSchema = z.record(z.string().regex(/^[a-zA-Z0-9]+$/u), z.object({ tallies: z.array(placeTallySchema), contest: z.object({ ballotQuestion: z.string().nullable() }).nullish() }).nullable())
export type PlaceTalliesResponse = z.infer<typeof placeTalliesResponseSchema>

/** The president's 2025 election: each round's national result, and the second round by county. */
export const presidentResponseSchema = scopeCountiesResponseSchema.extend({ r1: talliesSchema.nullable(), r2: talliesSchema.nullable() })
export type PresidentResponse = z.infer<typeof presidentResponseSchema>

/** One page of a county's localities at the Chamber 2024, from the county's own contest. */
export const chamberPlacesResponseSchema = z.object({
  places: z.object({
    total: z.number().int(),
    hasMore: z.boolean(),
    items: z.array(z.object({ place: z.object({ sirutaCode: z.string().nullable(), name: z.string() }), tallies: z.array(mapTallySchema) })),
  }),
})
export type ChamberPlacesResponse = z.infer<typeof chamberPlacesResponseSchema>

/** One county's council, read from its own contest. */
export const countyCouncilResponseSchema = z.object({ electionResult: talliesSchema.nullable() })
export type CountyCouncilResponse = z.infer<typeof countyCouncilResponseSchema>
