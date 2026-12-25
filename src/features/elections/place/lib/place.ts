import { MAYOR_YEARS, mayorOccurrence } from '../../lib/mayor-ballots'
import { MAP_BALLOT_OCCURRENCE } from '../../analytics/lib/map-ballots'
import { REFERENDUM_QUESTIONS } from '../../analytics/lib/referendum-questions'
import { ELECTIONS_REFERENDUMS } from '@/schemas/elections-search'
import { ballotName } from '../../analytics/lib/display-name'
import { lineFor, listName } from '../../results/lib/contenders'
import type { PlaceJurisdiction, PlaceTalliesResponse, PlaceTurnoutsResponse } from '@/schemas/elections-results'
import { isJoinedList, type Line } from '../../analytics/lib/lines'
import { LOCAL_2024 } from '../../analytics/lib/mandates'
import { EUROPEAN_2024, PARLIAMENT_2020, PARLIAMENT_2024 } from '../../analytics/lib/parties'
import { PRESIDENT_2025_ROUNDS } from '../../analytics/lib/president'
import { countsNotesOf, type CountsNote } from '../../analytics/lib/turnout'

export { isSiruta } from './cui-map'

/**
 * `/alegeri/loc/<SIRUTA>`, one locality's elections (owner, 30 November 2026: local first; candidates as on a
 * contest page, read in the browser only). Each election is the locality's own scope inside the contest that holds
 * it: its mayor and council contests, the county's Chamber and Senate contests, the national contest of the
 * president and of the European Parliament; and, to compare, the county's and the country's scope of the 2024
 * Parliament, the 2025 runoff and the 2024 European election. Two reads: the turnout and race of every election
 * (name-free, the server's), and the vote rows with their labels (the browser's).
 */

/** The Capital as a whole: its general mayor and General Council are its own races. */
export const CAPITAL = '179132'

export type PlaceShape = 'locality' | 'sector' | 'capital'

export type PlaceIdentity = {
  readonly siruta: string
  readonly name: string
  readonly countyCode: string | null
  readonly countyName: string | null
  readonly shape: PlaceShape
}

/** The contest that names the place and proves it exists: its 2024 mayor's (the Capital's general mayor's). */
export const identityContestKey = (siruta: string) => (siruta === CAPITAL ? `${LOCAL_2024}:general_mayor:uat:${CAPITAL}` : `${LOCAL_2024}:mayor:uat:${siruta}`)

export function identityOf(place: PlaceJurisdiction, siruta: string, historical = false): PlaceIdentity | null {
  if (place.placeKey !== `uat:${siruta}` || (!historical && (!place.countyCode || !place.name))) return null
  return {
    siruta,
    name: place.name || siruta,
    countyCode: place.countyCode,
    countyName: place.countyName,
    shape: siruta === CAPITAL ? 'capital' : place.countyCode === 'B' ? 'sector' : 'locality',
  }
}

const [P2025A, P2025B] = PRESIDENT_2025_ROUNDS
const P2024 = 'ro:presidential:2024:2024-11-24'
const P2019B = 'ro:presidential:2019:2019-11-24'
const EU2019 = 'ro:european:2019:2019-05-26'

export type PlaceElection = {
  /** The alias: the read's key for the election. */
  readonly key: string
  readonly occurrence: string
  readonly mayorDay?: 'general' | 'deciding'
  readonly office: string
  /** The scope read: the place, its county, or the country (for the comparisons). */
  readonly scope: 'place' | 'county' | 'nation'
  /** The contest that holds the scope; none for the country's aggregate of an office (the Chamber). */
  readonly contest: string | null
}

/** The comparisons an election has: its county's and its country's scope, by alias. */
export const COMPARISONS: Readonly<Record<string, { readonly county?: string; readonly nation: string }>> = {
  chamber2024: { county: 'chamber2024County', nation: 'chamber2024Nation' },
  p2025b: { county: 'p2025bCounty', nation: 'p2025bNation' },
  eu2024: { county: 'eu2024County', nation: 'eu2024Nation' },
}

export const EARLIER_PRESIDENT = ['p2019a', 'p2014b', 'p2014a', 'p2000b', 'p2000a'] as const
export const EARLIER_EUROPEAN = ['eu2014', 'eu2009', 'eu2007'] as const

const EARLIER_KEYS: ReadonlySet<string> = new Set([...EARLIER_PRESIDENT, ...EARLIER_EUROPEAN])
export type PlaceBatch = 'base' | 'earlier' | 'referendums'

export function placeBatchOf(key: string): PlaceBatch {
  if (key.startsWith('r')) return 'referendums'
  return EARLIER_KEYS.has(key) ? 'earlier' : 'base'
}

/** Wider contests with UAT figures, also used to locate a historical reporting place. */
function historicalElections(scope: PlaceElection['scope']): PlaceElection[] {
  return [
    ...EARLIER_PRESIDENT.map(key => ({ key, occurrence: MAP_BALLOT_OCCURRENCE[key], office: 'president' })),
    ...EARLIER_EUROPEAN.map(key => ({ key, occurrence: MAP_BALLOT_OCCURRENCE[key], office: 'european_parliament' })),
    ...ELECTIONS_REFERENDUMS.filter(key => key !== 'r1991').map(key => ({
      key, occurrence: REFERENDUM_QUESTIONS[key].occurrence, office: 'referendum:' + REFERENDUM_QUESTIONS[key].question,
    })),
  ].map(election => ({ ...election, scope, contest: `${election.occurrence}:${election.office}:national` }))
}

/** Place results and their explicitly labelled county/national comparisons. */
export function placeElections(place: Pick<PlaceIdentity, 'siruta' | 'countyCode' | 'shape'>): readonly PlaceElection[] {
  const uat = `uat:${place.siruta}`
  const isCapital = place.shape === 'capital'
  // The Capital as a whole is served as its county's scope (`county:B`) outside its own local races; its county is itself.
  const wide: PlaceElection['scope'] = isCapital ? 'county' : 'place'
  const own = (key: string, occurrence: string, office: string): PlaceElection => ({ key, occurrence, office, scope: 'place', contest: `${occurrence}:${office}:${uat}` })
  const capital = (key: string, office: string): PlaceElection => ({ key, occurrence: LOCAL_2024, office, scope: 'place', contest: `${LOCAL_2024}:${office}:uat:${CAPITAL}` })
  const county = (key: string, occurrence: string, office: string, scope: PlaceElection['scope'] = wide): PlaceElection => ({ key, occurrence, office, scope, contest: `${occurrence}:${office}:county:${place.countyCode}` })
  const nation = (key: string, occurrence: string, office: string, scope: PlaceElection['scope'] = wide): PlaceElection => ({ key, occurrence, office, scope, contest: `${occurrence}:${office}:national` })
  const inCounty = (election: PlaceElection) => (isCapital ? [] : [election])
  const local: PlaceElection[] = isCapital
    ? [capital('generalMayor2024', 'general_mayor'), capital('generalCouncil2024', 'general_council')]
    : [
        ...MAYOR_YEARS.flatMap((year): PlaceElection[] => {
          const key = `mayor${year}`
          const general = mayorOccurrence(year)
          const deciding = mayorOccurrence(year, place.siruta)
          const ballot = own(key, deciding, 'mayor')
          return deciding === general ? [ballot] : [
            { ...ballot, mayorDay: 'deciding' },
            { ...own(key + 'FirstDay', general, 'mayor'), mayorDay: 'general' },
          ]
        }),
        own('council2024', LOCAL_2024, 'local_council'),
        ...(place.shape === 'sector' ? [capital('generalMayor2024', 'general_mayor'), capital('generalCouncil2024', 'general_council')] : [county('countyCouncil2024', LOCAL_2024, 'county_council')]),
      ]
  const elections: PlaceElection[] = [
    ...local,
    county('chamber2024', PARLIAMENT_2024, 'chamber'),
    county('senate2024', PARLIAMENT_2024, 'senate'),
    county('chamber2020', PARLIAMENT_2020, 'chamber'),
    county('senate2020', PARLIAMENT_2020, 'senate'),
    ...inCounty(county('chamber2024County', PARLIAMENT_2024, 'chamber', 'county')),
    { key: 'chamber2024Nation', occurrence: PARLIAMENT_2024, office: 'chamber', scope: 'nation', contest: null },
    nation('p2025b', P2025B ?? '', 'president'),
    nation('p2025a', P2025A ?? '', 'president'),
    nation('p2024', P2024, 'president'),
    nation('p2019b', P2019B, 'president'),
    ...inCounty(nation('p2025bCounty', P2025B ?? '', 'president', 'county')),
    nation('p2025bNation', P2025B ?? '', 'president', 'nation'),
    nation('eu2024', EUROPEAN_2024, 'european_parliament'),
    nation('eu2019', EU2019, 'european_parliament'),
    ...inCounty(nation('eu2024County', EUROPEAN_2024, 'european_parliament', 'county')),
    nation('eu2024Nation', EUROPEAN_2024, 'european_parliament', 'nation'),
    ...historicalElections(wide),
    ...(place.siruta === '119386' ? [own('r2026', 'ro:referendum:2026:2026-06-14:2026-06-14', 'referendum:q1')] : []),
    ...(place.countyCode === 'B' ? (['a', 'b', 'c'] as const).map((suffix, index) => {
      const occurrence = 'ro:referendum:2024:2024-11-24'
      const office = `referendum:q${index + 1}`
      return { key: 'r2024' + suffix, occurrence, office, scope: 'place' as const, contest: `${occurrence}:${office}:uat:${CAPITAL}` }
    }) : []),
  ]
  return place.countyCode ? elections : elections.filter(e => e.scope !== 'county' && !e.contest?.includes(':county:'))
}

const SCOPE_VARIABLE: Readonly<Record<PlaceElection['scope'], string>> = { place: '$place', county: '$county', nation: '"national"' }

/** One request for the place's elections; the place and its county are the request's variables. */
export function placeQuery(name: string, elections: readonly PlaceElection[], fields: string | ((election: PlaceElection) => string)): string {
  const variables = [...new Set(elections.map(e => SCOPE_VARIABLE[e.scope]).filter(scope => scope.startsWith('$')))]
  const parameters = variables.length ? '(' + variables.map(variable => variable + ': ID!').join(', ') + ')' : ''
  return `query ${name}${parameters} {\n${elections
    .map((election) => `  ${election.key}: electionResult(occurrenceKey: "${election.occurrence}", office: "${election.office}", scopeKey: ${SCOPE_VARIABLE[election.scope]}${election.contest ? `, contestKey: "${election.contest}"` : ''}) { ${typeof fields === 'string' ? fields : fields(election)} }`)
    .join('\n')}\n}`
}

export const placeVariables = (place: PlaceIdentity) => ({ place: `uat:${place.siruta}`, ...(place.countyCode ? { county: `county:${place.countyCode}` } : {}) })

// ───────────────────────────────────────────────────── the folds ──

export type PlaceTurnout = {
  readonly annulled?: boolean
  readonly registered: number | null
  readonly voted: number | null
  /** The served rate (0–1); `null` where the API serves none, never computed here. */
  readonly rate: number | null
  readonly issues?: readonly string[]
  readonly notes: readonly CountsNote[]
  /** Whether the race between the first two is computed: `null` where it is not (votes that do not count the same voters, a known defect). */
  readonly race: { readonly tied: boolean } | null
}

/** Each election's turnout, by its key; an election the API serves nothing for is `null`, never zero. */
export function placeTurnoutsOf(raw: PlaceTurnoutsResponse): Readonly<Record<string, PlaceTurnout | null>> {
  return Object.fromEntries(
    Object.entries(raw).map(([key, result]) => {
      if (!result) return [key, null]
      const count = (measure: string) => {
        const value = result.turnout.find((row) => row.measure === measure)?.value
        return value === undefined ? null : Number(value)
      }
      const percent = result.participation?.percent
      const issues = [...new Set([...result.turnout, ...(result.coverage ?? [])].flatMap(row => row.issues).concat(result.race?.issues ?? []))]
      const annulled = result.contest?.status === 'annulled'
      return [key, { annulled, registered: count('registered'), voted: count('voted'), rate: percent == null ? null : Number(percent) / 100, issues, notes: countsNotesOf(result.turnout), race: annulled ? null : result.race }]
    }),
  )
}

export type Contender = {
  /** The printed candidate and backing party, or the competitor label when no candidate is served. */
  readonly name: string
  /** The printed label, where the name shortens it. */
  readonly full?: string
  readonly line: Line
  readonly votes: number
  /** Of the place's valid votes (0–1), as the API serves it; `null` where it serves none (votes that count other voters). */
  readonly share: number | null
  /** Whether the row is an alliance's or a list's, not the party's own: its earlier or wider share is not the party's. */
  readonly list: boolean
  readonly suspect: boolean
  /** Several independents counted together: no contestant. The page names them as a contest page does, and none of them is first. */
  readonly bucket?: true
}

export type PlaceBallot = {
  readonly issues: readonly string[]
  readonly question?: string | null
  readonly contenders: readonly Contender[]
  /** The source cannot establish the full list of contestants: the votes are as reported, with no ranking. */
  readonly incomplete: boolean
}

/** A ballot's vote rows, largest first, named and coloured as on the contest page; `byLine` joins a party's own rows on its line (the party elections). */
function ballotOf(result: NonNullable<PlaceTalliesResponse[string]>, byLine: boolean): PlaceBallot | null {
  const rows = result.tallies.filter((tally) => tally.measure === 'votes')
  if (rows.length === 0) return null
  const groups = new Map<string, Contender>()
  rows.forEach((tally, index) => {
    const line = lineFor(tally.competitor)
    const list = tally.competitor.kind !== 'party' || isJoinedList(tally.competitor.label)
    const key = byLine && !list && line !== 'other' && line !== 'ind' ? line : `${index}`
    const percent = tally.share?.percent
    const share = percent == null ? null : Number(percent) / 100
    const was = groups.get(key)
    const candidate = !byLine && tally.candidate ? ballotName(tally.candidate.label) : null
    const printed = ballotName(tally.competitor.label)
    const independent = tally.competitor.kind === 'independent'
    const party = independent ? printed : listName(tally.competitor, line)
    groups.set(key, {
      name: candidate === null ? party : independent ? candidate : `${candidate} · ${party}`,
      ...(party !== printed ? { full: candidate === null ? printed : `${candidate} · ${printed}` } : {}),
      line,
      list,
      votes: (was?.votes ?? 0) + Number(tally.value),
      share: was ? (was.share === null || share === null ? null : was.share + share) : share,
      suspect: (was?.suspect ?? false) || tally.status === 'SUSPECT',
      ...(tally.competitor.kind === 'independents_bucket' ? { bucket: true as const } : {}),
    })
  })
  const contenders = [...groups.values()].sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name, 'ro'))
  return { contenders, question: result.contest?.ballotQuestion, issues: [...new Set(rows.flatMap(row => row.issues))], incomplete: rows.some((tally) => tally.issues.includes('INCOMPLETE_BALLOT_ROSTER')) }
}

/** The single-seat races (a person on the ballot), each row its own; the rest by line. */
const PERSON_RACES = /^(mayor|generalMayor|p)\d/u

export function placeBallotsOf(raw: PlaceTalliesResponse): Readonly<Record<string, PlaceBallot | null>> {
  return Object.fromEntries(Object.entries(raw).map(([key, result]) => [key, result ? ballotOf(result, !PERSON_RACES.test(key)) : null]))
}

type CountedBallot = { readonly election: PlaceElection; readonly ballot: PlaceBallot | null | undefined; readonly turnout: PlaceTurnout | null | undefined }

/**
 * The first place of a ballot, of the votes cast here. Only where the server computed the race, with no tie, over a
 * complete list of contestants, and the ballot was not annulled: an annulled one keeps its votes, and a race left
 * uncomputed counts voters who are not the same or has a known defect. A referendum has answers, not a first place,
 * and several independents counted together are no contestant (`results/lib/contenders.ts`).
 */
export function firstOf({ election, ballot, turnout }: CountedBallot): Contender | undefined {
  if (!ballot || ballot.incomplete || ballot.contenders[0]?.bucket || election.office.startsWith('referendum:')) return undefined
  return !turnout?.annulled && turnout?.race && !turnout.race.tied ? ballot.contenders[0] : undefined
}

/** A ballot as the server's page gets it. */
export type PlaceLead = {
  readonly first: Pick<Contender, 'name' | 'votes' | 'share' | 'line'> | null
  /** The height of its bars and of what stands under them, in rem: on a phone, and from `sm`. A referendum has none. */
  readonly room?: readonly [phone: number, wide: number]
  /** How many voted, for a ballot whose turnout the page does not have yet. */
  readonly turnout?: Pick<PlaceTurnout, 'rate' | 'voted'>
}

/** Whether the ballot is for one seat, a person's; the others are for lists. */
export const isPersonRace = (key: string) => PERSON_RACES.test(key)

/** How many of a ballot's rows the page draws. */
export function rowsShown(key: string): number {
  if (key === 'p2025b' || key === 'p2019b') return 2
  if (key.startsWith('mayor')) return 4
  return isPersonRace(key) ? 5 : 6
}

/** The round a presidential ballot was, where there were two. */
export function presidentialRound(key: string): 1 | 2 | undefined {
  if (!/^p\d{4}[ab]$/u.test(key)) return undefined
  return key.endsWith('a') ? 1 : 2
}

/**
 * A contender's share in another ballot (the county's, the country's, an earlier election's): the same party's own
 * row, or the same independent; never an alliance's or a list's row standing in for a party, either way.
 */
export function shareIn(ballot: PlaceBallot | null | undefined, contender: Contender): number | undefined {
  if (!ballot) return undefined
  const same =
    contender.line === 'other' || contender.line === 'ind' || contender.list
      ? ballot.contenders.find((row) => row.name === contender.name && row.list === contender.list)
      : ballot.contenders.find((row) => row.line === contender.line && !row.list)
  return same?.share ?? undefined
}

/**
 * The heights a ballot is drawn in, in rem, on a phone and from `sm`. Each copies what it is named after: `ShareBars`,
 * and in the page's `Ballot` the list of votes without shares and the notes under both, with the space over them. A
 * name that takes a second line is not counted.
 */
export const BALLOT_ROOM = {
  shareBarsRow: [2.375, 1.25],
  shareBarsGap: [1, 0.625],
  votesRow: [1.25, 1.25],
  votesGap: [0.375, 0.375],
  incompleteNote: [2.5, 2.5],
  raceNote: [2.5, 2.5],
  tieNote: [1.5, 1.5],
  sharesNote: [2.5, 2.5],
  comparison: [2.5, 1.5],
} as const satisfies Readonly<Record<string, readonly [phone: number, wide: number]>>

/** The room of a ballot's bars and of the notes under them, by the number of its rows. */
function roomOf({ ballot, turnout, shown, compared }: { readonly ballot: PlaceBallot; readonly turnout: PlaceTurnout | null | undefined; readonly shown: readonly Contender[]; readonly compared: boolean }): NonNullable<PlaceLead['room']> {
  const shared = shown.every((contender) => contender.share !== null)
  const [row, gap] = shared ? [BALLOT_ROOM.shareBarsRow, BALLOT_ROOM.shareBarsGap] : [BALLOT_ROOM.votesRow, BALLOT_ROOM.votesGap]
  const counted = !turnout?.annulled
  const notes = [
    counted && ballot.incomplete && BALLOT_ROOM.incompleteNote,
    counted && !ballot.incomplete && turnout?.race === null && BALLOT_ROOM.raceNote,
    counted && !ballot.incomplete && turnout?.race?.tied && BALLOT_ROOM.tieNote,
    !shared && BALLOT_ROOM.sharesNote,
    compared && BALLOT_ROOM.comparison,
  ].filter((note) => typeof note === 'object')
  const height = (screen: 0 | 1) => shown.length * (row[screen] + gap[screen]) - gap[screen] + notes.reduce((sum, note) => sum + note[screen], 0)
  return [height(0), height(1)]
}

/** Read for a line or a mark at another ballot, never drawn themselves: whoever is first there is not named. */
const BESIDE: ReadonlySet<string | undefined> = new Set(['chamber2020', 'senate2020', ...Object.values(COMPARISONS).flatMap(({ county, nation }) => [county, nation])])

/**
 * What the server's page says of its ballots before the browser has read them: each one's first place, or null where
 * none is named, and the room of its bars; null for a ballot the source has no votes for.
 */
export function placeLeadsOf({
  place,
  ballots,
  turnouts,
}: {
  readonly place: PlaceIdentity
  readonly ballots: Readonly<Record<string, PlaceBallot | null>>
  readonly turnouts: Readonly<Record<string, PlaceTurnout | null>>
}): Readonly<Record<string, PlaceLead | null>> {
  const leadOf = (election: PlaceElection, ballot: PlaceBallot): PlaceLead => {
    const { key, office } = election
    const turnout = turnouts[key]
    const contender = firstOf({ election, ballot, turnout })
    const first = contender ? { name: contender.name, votes: contender.votes, share: contender.share, line: contender.line } : null
    if (office.startsWith('referendum:')) return { first }
    const { county, nation } = COMPARISONS[key] ?? {}
    const compared = contender?.share != null && [county, nation].some((other) => other !== undefined && shareIn(ballots[other], contender) !== undefined)
    // The page has the turnout of the other ballots already; it stands beside the title, and may take the title a line.
    const told = placeBatchOf(key) === 'earlier' && turnout ? { turnout: { rate: turnout.rate, voted: turnout.voted } } : {}
    return { first, room: roomOf({ ballot, turnout, shown: ballot.contenders.slice(0, rowsShown(key)), compared }), ...told }
  }
  return Object.fromEntries(
    placeElections(place)
      .filter(({ key, mayorDay }) => !BESIDE.has(key) && mayorDay !== 'general')
      .flatMap((election) => {
        const ballot = ballots[election.key]
        return ballot === undefined ? [] : [[election.key, ballot && leadOf(election, ballot)] as const]
      }),
  )
}
