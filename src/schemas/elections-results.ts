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
const turnoutSchema = z.object({ turnout: z.array(turnoutRowSchema), participation: z.object({ percent: z.string().nullable() }).nullable() })
const turnoutScopesSchema = z.object({ total: z.number().int(), items: z.array(turnoutSchema) })

export const TURNOUT_DAYS = ['c2020', 'eu2024', 'lc2024', 'p2024', 'c2024', 'p2025a', 'p2025b'] as const
export type TurnoutDayKey = (typeof TURNOUT_DAYS)[number]

/** Each day's national turnout and its abroad figures: the diaspora contest (parliamentary) or scope (European, presidential). */
export const turnoutDaysResponseSchema = z.object({
  c2020: turnoutSchema.nullable(),
  c2020Abroad: turnoutSchema.nullable(),
  eu2024: turnoutSchema.nullable(),
  eu2024Abroad: turnoutScopesSchema,
  lc2024: turnoutSchema.nullable(),
  p2024: turnoutSchema.nullable(),
  p2024Abroad: turnoutScopesSchema,
  c2024: turnoutSchema.nullable(),
  c2024Abroad: turnoutSchema.nullable(),
  p2025a: turnoutSchema.nullable(),
  p2025aAbroad: turnoutScopesSchema,
  p2025b: turnoutSchema.nullable(),
  p2025bAbroad: turnoutScopesSchema,
})
export type TurnoutDaysResponse = z.infer<typeof turnoutDaysResponseSchema>

const countyTurnoutSchema = z.object({
  total: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(turnoutSchema.extend({ place: z.object({ countyCode: z.string().nullable() }) })),
})

/** The counties' turnout on the five days that serve it in one place (no parliamentary day: S8). */
export const countyTurnoutResponseSchema = z.object({
  eu2024: countyTurnoutSchema,
  lc2024: countyTurnoutSchema,
  p2024: countyTurnoutSchema,
  p2025a: countyTurnoutSchema,
  p2025b: countyTurnoutSchema,
})
export type CountyTurnoutResponse = z.infer<typeof countyTurnoutResponseSchema>

const placeTurnoutSchema = z.object({
  total: z.number().int(),
  hasMore: z.boolean(),
  items: z.array(turnoutSchema.extend({ place: z.object({ sirutaCode: z.string().nullable(), name: z.string() }) })),
})

/** One page of a county's localities at the Chamber, 2020 and 2024, from the county's own contest. */
export const placeTurnoutResponseSchema = z.object({ c2020: placeTurnoutSchema, c2024: placeTurnoutSchema })
export type PlaceTurnoutResponse = z.infer<typeof placeTurnoutResponseSchema>

/**
 * The Hartă view's reads: party votes per county (the Chamber's 42 county contests in one request, aliased by
 * county; the European election's and the local councils' county scopes), and one county's localities at the
 * Chamber. The map needs no issue codes, so they are not read; a tally read without them carries none.
 */
const mapTallySchema = electionResultTallySchema.extend({ issues: z.array(z.string()).default([]) })
const mapTalliesSchema = z.object({ tallies: z.array(mapTallySchema) })

/** The Chamber by county: one alias per county contest (`c_AB` … `c_B`); `null` where the contest serves nothing. */
export const chamberCountiesResponseSchema = z.record(z.string().regex(/^c_[A-Z]{1,2}$/u), mapTalliesSchema.nullable())
export type ChamberCountiesResponse = z.infer<typeof chamberCountiesResponseSchema>

/** An election's county scopes, all on one page (42 counties at most). */
export const scopeCountiesResponseSchema = z.object({
  counties: z.object({
    total: z.number().int(),
    hasMore: z.boolean(),
    items: z.array(z.object({ place: z.object({ countyCode: z.string().nullable() }), tallies: z.array(mapTallySchema) })),
  }),
})
export type ScopeCountiesResponse = z.infer<typeof scopeCountiesResponseSchema>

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
