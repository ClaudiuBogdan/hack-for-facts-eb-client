import { useQuery } from '@tanstack/react-query'
import { lineOfCompetitor, type Line } from '@/features/elections/analytics/lib/lines'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ElectionResultTally } from '@/schemas/elections-results'

/**
 * The place page prototype's one read (owner, 30 November 2026: local first, names as on a contest page): every
 * election of one locality in one request, about 23 aliases (the API takes 50). Each result is the locality's own
 * scope inside the contest that holds it: its mayor and council contests, the county's Chamber and Senate contests,
 * the national contest of the president and of the European Parliament; and the county's scope of the 2024
 * Parliament, the 2025 runoff and the 2024 European election, to compare. Read in the browser only: it holds names.
 */

export type PlaceSample = {
  readonly siruta: string
  readonly name: string
  readonly county: string
  readonly countyName: string
  readonly kind: string
  /** Bucharest's sectors: a sector mayor and council, and the Capital's general mayor and council voted in the sector. */
  readonly sector: boolean
}

export const PLACE_SAMPLES: readonly PlaceSample[] = [
  { siruta: '54975', name: 'Municipiul Cluj-Napoca', county: 'CJ', countyName: 'Cluj', kind: 'reședință de județ', sector: false },
  { siruta: '119386', name: 'Comuna Sânger', county: 'MS', countyName: 'Mureș', kind: 'comună', sector: false },
  { siruta: '179169', name: 'Sectorul 3', county: 'B', countyName: 'București', kind: 'sector al Capitalei', sector: true },
]

export type Candidate = { readonly label: string; readonly kind: string; readonly line: Line; readonly votes: number; readonly share: number }

export type PlaceResult = {
  readonly candidates: readonly Candidate[]
  readonly whole: number
  readonly registered: number | null
  readonly voted: number | null
  /** The served rate (0–1); none where the API serves none. */
  readonly rate: number | null
  readonly tied: boolean | null
  readonly suspect: boolean
}

type Ask = { readonly alias: string; readonly occurrence: string; readonly office: string; readonly scope: string; readonly contest: string }

const LOCAL = { 2012: 'ro:local:2012:2012-06-10', 2016: 'ro:local:2016:2016-06-05', 2020: 'ro:local:2020:2020-09-27', 2024: 'ro:local:2024:2024-06-09' } as const
const PARLIAMENT = { 2020: 'ro:parliamentary:2020:2020-12-06', 2024: 'ro:parliamentary:2024:2024-12-01' } as const
const PRESIDENT = {
  p2019a: 'ro:presidential:2019:2019-11-10',
  p2019b: 'ro:presidential:2019:2019-11-24',
  p2024: 'ro:presidential:2024:2024-11-24',
  p2025a: 'ro:presidential:2025:2025-05-04',
  p2025b: 'ro:presidential:2025:2025-05-18',
} as const
const EUROPEAN = { eu2019: 'ro:european:2019:2019-05-26', eu2024: 'ro:european:2024:2024-06-09' } as const

function asksOf(place: PlaceSample): readonly Ask[] {
  const uat = `uat:${place.siruta}`
  const own = (alias: string, occurrence: string, office: string) => ({ alias, occurrence, office, scope: uat, contest: `${occurrence}:${office}:${uat}` })
  const inCounty = (alias: string, occurrence: string, office: string, scope = uat) => ({ alias, occurrence, office, scope, contest: `${occurrence}:${office}:county:${place.county}` })
  const inNation = (alias: string, occurrence: string, office: string, scope = uat) => ({ alias, occurrence, office, scope, contest: `${occurrence}:${office}:national` })
  const capital = 'uat:179132'
  return [
    ...([2012, 2016, 2020, 2024] as const).map((year) => own(`mayor${year}`, LOCAL[year], 'mayor')),
    own('council2024', LOCAL[2024], 'local_council'),
    ...(place.sector
      ? [
          { alias: 'generalMayor2024', occurrence: LOCAL[2024], office: 'general_mayor', scope: uat, contest: `${LOCAL[2024]}:general_mayor:${capital}` },
          { alias: 'generalCouncil2024', occurrence: LOCAL[2024], office: 'general_council', scope: uat, contest: `${LOCAL[2024]}:general_council:${capital}` },
        ]
      : [inCounty('countyCouncil2024', LOCAL[2024], 'county_council')]),
    ...([2020, 2024] as const).flatMap((year) => [inCounty(`chamber${year}`, PARLIAMENT[year], 'chamber'), inCounty(`senate${year}`, PARLIAMENT[year], 'senate')]),
    inCounty('chamber2024County', PARLIAMENT[2024], 'chamber', `county:${place.county}`),
    ...Object.entries(PRESIDENT).map(([alias, occurrence]) => inNation(alias, occurrence, 'president')),
    inNation('p2025bCounty', PRESIDENT.p2025b, 'president', `county:${place.county}`),
    ...Object.entries(EUROPEAN).map(([alias, occurrence]) => inNation(alias, occurrence, 'european_parliament')),
    inNation('eu2024County', EUROPEAN.eu2024, 'european_parliament', `county:${place.county}`),
  ]
}

type RawTally = { readonly measure: string; readonly value: string; readonly status: string; readonly competitor: ElectionResultTally['competitor'] }
type RawResult = {
  readonly tallies: readonly RawTally[]
  readonly turnout: readonly { readonly measure: string; readonly value: string }[]
  readonly participation: { readonly percent: string | null } | null
  readonly race: { readonly tied: boolean } | null
} | null

function resultOf(raw: RawResult): PlaceResult | null {
  if (!raw) return null
  const rows = raw.tallies.filter((tally) => tally.measure === 'votes')
  if (rows.length === 0) return null
  const whole = rows.reduce((sum, tally) => sum + Number(tally.value), 0)
  const count = (measure: string) => {
    const value = raw.turnout.find((row) => row.measure === measure)?.value
    return value == null ? null : Number(value)
  }
  const percent = raw.participation?.percent
  return {
    candidates: rows
      .map((tally) => ({ label: tally.competitor.label, kind: tally.competitor.kind, line: lineOfCompetitor(tally.competitor), votes: Number(tally.value), share: whole > 0 ? Number(tally.value) / whole : 0 }))
      .sort((a, b) => b.votes - a.votes),
    whole,
    registered: count('registered'),
    voted: count('voted'),
    rate: percent == null ? null : Number(percent) / 100,
    tied: raw.race ? raw.race.tied : null,
    suspect: rows.some((tally) => tally.status === 'SUSPECT'),
  }
}

export type PlaceElections = Readonly<Record<string, PlaceResult | null>>

const FIELDS = 'tallies { measure value status competitor { kind actorKey label } } turnout { measure value } participation { percent } race { tied }'

async function readPlace(place: PlaceSample, signal: AbortSignal): Promise<PlaceElections> {
  const asks = asksOf(place)
  const query = `query ElectionsPlace {\n${asks
    .map((ask) => `  ${ask.alias}: electionResult(occurrenceKey: "${ask.occurrence}", office: "${ask.office}", scopeKey: "${ask.scope}", contestKey: "${ask.contest}") { ${FIELDS} }`)
    .join('\n')}\n}`
  const data = await graphqlQuery<Record<string, RawResult>>(query, {}, { operationName: 'ElectionsPlace', signal, auth: 'none' })
  return Object.fromEntries(asks.map((ask) => [ask.alias, resultOf(data[ask.alias] ?? null)]))
}

export function usePlaceElections(place: PlaceSample) {
  return useQuery({ queryKey: ['proto-place', place.siruta], queryFn: ({ signal }) => readPlace(place, signal), staleTime: 10 * 60 * 1000 })
}
