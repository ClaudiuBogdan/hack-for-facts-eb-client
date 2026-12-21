import { mayorBallotDays, mayorOccurrence } from '../../lib/mayor-ballots'
import { BUCHAREST_MUNICIPALITY_SIRUTA } from '@/features/statistics/lib/territory'
import type { MayorTable } from '@/schemas/election-uat-table'
import { isAvailableMayoraltyPair, type MayoraltyPair } from '@/schemas/elections-search'
import { ballotName, PARTY_ACRONYMS, placeName } from './display-name'
import { NAMED_LINES, lineLabel, lineOfCompetitor, normaliseLabel } from './lines'
import { hasOnePlaceMembers, localLineByName, localPartyByKey, localPartyFamilies } from './local-party-families'

export const MAYORALTY_DAYS = {
  '2004': ['ro:local:2004:2004-06-06', 'ro:local:2004:2004-06-13', 'ro:local:2004:2004-06-20', 'ro:local:2004:2004-06-27'],
  '2012': mayorBallotDays('2012'),
  '2016': mayorBallotDays('2016'),
  '2020': mayorBallotDays('2020'),
  '2024': mayorBallotDays('2024'),
} as const

export type MayoraltyYear = keyof typeof MAYORALTY_DAYS
export const MAYORALTY_YEARS = Object.keys(MAYORALTY_DAYS) as MayoraltyYear[]

export function mayoraltyYears(pair: MayoraltyPair): readonly MayoraltyYear[] {
  return isAvailableMayoraltyPair(pair) ? pair.split('-') as MayoraltyYear[] : []
}

export function mayoraltyEditions(pair: MayoraltyPair): readonly (readonly string[])[] {
  return mayoraltyYears(pair).map(year => MAYORALTY_DAYS[year])
}

export function isDerivedMayoraltyYear(year: string): year is '2020' | '2024' {
  return year === '2020' || year === '2024'
}

/** `person` is the normalized ballot name of a single named independent, the only winner a person can be matched by. */
type Winner = { readonly key: string; readonly label: string; readonly families: readonly string[]; readonly person?: string }
type EditionPlace = {
  readonly name: string; readonly county: string | null; readonly winner: Winner | null; readonly winnerIssues: readonly string[]; readonly annulled: boolean
  /** The decisive ballot is served, but its ranking is withheld because the source roster misses a candidate's name. */
  readonly rankingWithheld: boolean
}
export type MayoraltyStatus = 'kept' | 'changed' | 'incomparable' | 'missing'
/** Why a place reads as it does, beyond its status (owner, 8 December 2026); the counts never change. */
export type MayoraltyNote = 'same-independent' | 'ranking-withheld'
export type MayoraltyPlace = {
  readonly unmatched: boolean
  readonly siruta: string
  readonly name: string
  readonly county: string | null
  readonly before: Winner | null
  readonly after: Winner | null
  readonly status: MayoraltyStatus
  readonly annulled: boolean
  readonly note: MayoraltyNote | null
}
export type MayoraltyCounts = Record<MayoraltyStatus, number>
export type MayoraltyComparison = ReturnType<typeof compareMayoralties>

const PARTY_CODES = new Set([...PARTY_ACRONYMS, ...NAMED_LINES])

/** A list with no reviewed membership needs an identifiable single organisation to be comparable. */
function isSinglePartyList(label: string, normalized: string, ballotDate: string): boolean {
  if (/\b(?:ALIANTA|COALITIA|BLOCUL)\b/u.test(normalized) || /[+&/]/u.test(label)) return false
  // Every „Mișcarea …" list among the 2012 winners was an electoral alliance (the BEC's 2012 sign list), so in a 2012
  // table an unreviewed one is not a single party. In any other edition „Mișcarea …" reads as the organisation it names.
  if (ballotDate.startsWith('2012-') && normalized.startsWith('MISCAREA ')) return false
  const words = normalized.toLowerCase().split(' ')
  const members = words.filter((word) => PARTY_CODES.has(word))
  if (new Set(members).size > 1 || PARTY_CODES.has(words[words.length - 1])) return false
  const organisations = normalized.match(/\b(?:PARTIDUL|PARTIDA|UNIUNEA|FORUMUL|ASOCIATIA|FEDERATIA|COMUNITATEA|MISCAREA|LIGA|GRUPAREA|FORMATIUNEA)\b/gu) ?? []
  return organisations.length === 1 && normalized.startsWith(`${organisations[0]} `)
}

/** `siruta` resolves the members of a researched one-place list; without it such a list has no families. */
function winnerOf(competitor: MayorTable['competitors'][number], ballotDate: string, siruta?: string): Winner {
  const label = ballotName(competitor.label)
  const name = normaliseLabel(competitor.label)
  const actorLine = lineOfCompetitor(competitor)
  if (actorLine === 'ind') return competitor.kind === 'independent' && name ? { key: 'ind', label, families: ['ind'], person: name } : { key: 'ind', label, families: ['ind'] }
  const ballotKey = name.toLowerCase().replace(/ /gu, '-')
  if (competitor.kind === 'ballot_option' || !name) return { key: `list:${ballotKey}`, label, families: [] }
  const line = actorLine !== 'other' ? actorLine : localLineByName(name) ?? lineOfCompetitor({ ...competitor, kind: 'list', actorKey: null })
  const families = localPartyFamilies(line, name, ballotDate, siruta)
  if (line !== 'other') return { key: line, label: lineLabel(line), families }
  const party = localPartyByKey(ballotKey)
  if (families.length || (competitor.kind === 'list' && !party && !isSinglePartyList(competitor.label, name, ballotDate))) return { key: `list:${ballotKey}`, label, families }
  const identity = competitor.actorKey ?? ballotKey
  const key = `party:${localPartyByKey(identity) ?? party ?? identity}`
  return { key, label, families: [key] }
}

export function resolveMayoraltyEdition(tables: readonly MayorTable[]) {
  const places = new Map<string, EditionPlace>()
  const unmatched = new Set<string>()
  // Every line on the edition's ballot, keyed as its winner is: a line that stood and won nothing counts 0, not „—".
  const stood = new Set<string>()
  for (const table of [...tables].sort((a, b) => a.occurrenceKey.localeCompare(b.occurrenceKey))) {
    for (const key of table.unmatched.placeKeys) unmatched.add(key.slice(4))
    const [, , year, date] = table.occurrenceKey.split(':')
    const derived = isDerivedMayoraltyYear(year) ? year : undefined
    const column = derived ? 'leader' : 'awarded'
    const defaultQuality = table.qualityDefaults.find((q) => q.column === column)
    const exceptions = new Map(table.qualityExceptions.filter(({ quality }) => quality.column === column).map(({ placeIndex, quality }) => [placeIndex, quality]))
    const winners = table.competitors.map((competitor) => winnerOf(competitor, date))
    for (const { key } of winners) stood.add(key)
    table.siruta.forEach((siruta, i) => {
      const previous = places.get(siruta)
      const quality = exceptions.get(i) ?? defaultQuality
      const annulled = quality?.issues.includes('CONTAINS_ANNULLED_CONTEST') === true
      const index = table[column][i]
      const applicable = !derived || table.occurrenceKey === mayorOccurrence(derived, siruta)
      const eligible = quality && !annulled && applicable && (!derived || (table.tied[i] === false && quality.finality === 'final'))
      const winner = eligible && index != null ? (hasOnePlaceMembers(siruta) ? winnerOf(table.competitors[index], date, siruta) : winners[index]) : null
      if (winner) stood.add(winner.key)
      const withheld = derived !== undefined && applicable && index == null && quality?.issues.includes('INCOMPLETE_BALLOT_ROSTER') === true
      places.set(siruta, {
        name: table.name[i], county: table.countyCode[i] ?? null,
        winner: winner ?? previous?.winner ?? null, winnerIssues: winner && quality ? quality.issues : previous?.winnerIssues ?? [],
        annulled: annulled || previous?.annulled === true,
        rankingWithheld: winner ? false : withheld || previous?.rankingWithheld === true,
      })
    })
  }
  // The citywide office is general_mayor. Only the sectors have ordinary mayoralties.
  places.delete(BUCHAREST_MUNICIPALITY_SIRUTA)
  unmatched.delete(BUCHAREST_MUNICIPALITY_SIRUTA)
  return { places, unmatched, stood, county: tables[0]?.requestedCountyCode ?? null }
}

function statusOf(before: Winner | null, after: Winner | null): MayoraltyStatus {
  if (!before || !after) return 'missing'
  if (!before.families.length || !after.families.length || (before.key === 'ind' && after.key === 'ind')) return 'incomparable'
  return before.families.some((family) => after.families.includes(family)) ? 'kept' : 'changed'
}

function noteOf(status: MayoraltyStatus, before: EditionPlace | undefined, after: EditionPlace | undefined): MayoraltyNote | null {
  const [first, last] = [before?.winner, after?.winner]
  if (status === 'incomparable' && first?.person !== undefined && first.person === last?.person) return 'same-independent'
  if (status === 'missing' && ((!first && before?.rankingWithheld) || (!last && after?.rankingWithheld))) return 'ranking-withheld'
  return null
}

const emptyCounts = (): MayoraltyCounts => ({ kept: 0, changed: 0, incomparable: 0, missing: 0 })

export function compareMayoralties(beforeDays: readonly MayorTable[], afterDays: readonly MayorTable[]) {
  return compareResolvedMayoralties(resolveMayoraltyEdition(beforeDays), resolveMayoraltyEdition(afterDays))
}

export type MayoraltyEdition = ReturnType<typeof resolveMayoraltyEdition>

export function compareResolvedMayoralties(before: MayoraltyEdition, after: MayoraltyEdition) {
  const unmatched = new Set([...before.unmatched, ...after.unmatched])
  const codes = new Set([...before.places.keys(), ...after.places.keys(), ...unmatched])
  const places: MayoraltyPlace[] = []
  const counties = new Map<string, MayoraltyCounts>()
  const issues = new Set<string>()
  const totals = emptyCounts()
  for (const siruta of codes) {
    const earlier = before.places.get(siruta)
    const later = after.places.get(siruta)
    for (const issue of earlier?.winnerIssues ?? []) issues.add(issue)
    for (const issue of later?.winnerIssues ?? []) issues.add(issue)
    const first = earlier?.winner ?? null
    const last = later?.winner ?? null
    const historical = unmatched.has(siruta)
    const status = historical ? 'missing' : statusOf(first, last)
    const county = later?.county ?? earlier?.county ?? after.county ?? before.county
    places.push({ siruta, unmatched: historical, name: placeName(later?.name ?? earlier?.name ?? siruta), county, before: first, after: last, status, annulled: !!(earlier?.annulled || later?.annulled), note: historical ? null : noteOf(status, earlier, later) })
    totals[status]++
    if (county) {
      const counts = counties.get(county) ?? emptyCounts()
      counts[status]++
      counties.set(county, counts)
    }
  }
  return { places, counties, totals, unmatched: unmatched.size, issues: [...issues] }
}

export function keptShare(counts: MayoraltyCounts | undefined): number | null {
  if (!counts || counts.kept + counts.changed === 0) return null
  return counts.kept / (counts.kept + counts.changed)
}

type Flow = { readonly from: string; readonly to: string; readonly status: Exclude<MayoraltyStatus, 'missing'>; count: number }
const NAMED_FLOW_LINES = 6

/** Rank ballot lines at both ends of observed transitions. Folding cannot change a place's status. */
export function mayorFlows(places: readonly MayoraltyPlace[], limit = NAMED_FLOW_LINES): Flow[] {
  const transitions: Omit<Flow, 'count'>[] = []
  const appearances = new Map<string, number>()
  for (const { status, before, after } of places) {
    if (status === 'missing' || !before || !after) continue
    transitions.push({ from: before.key, to: after.key, status })
    for (const key of [before.key, after.key]) appearances.set(key, (appearances.get(key) ?? 0) + 1)
  }
  const top = new Set([...appearances].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ro')).slice(0, limit).map(([key]) => key))
  const flows = new Map<string, Flow>()
  for (const { from: first, to: last, status } of transitions) {
    const from = top.has(first) ? first : 'other'
    const to = top.has(last) ? last : 'other'
    const key = JSON.stringify([from, to, status])
    const flow = flows.get(key) ?? { from, to, status, count: 0 }
    flow.count++
    flows.set(key, flow)
  }
  return [...flows.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from, 'ro') || a.to.localeCompare(b.to, 'ro') || a.status.localeCompare(b.status))
}
