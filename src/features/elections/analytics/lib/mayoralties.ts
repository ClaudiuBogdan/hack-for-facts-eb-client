import { BUCHAREST_MUNICIPALITY_SIRUTA } from '@/features/statistics/lib/territory'
import type { MayorTable } from '@/schemas/election-uat-table'
import type { MayoraltyPair } from '@/schemas/elections-search'
import { ballotName, PARTY_ACRONYMS, placeName } from './display-name'
import { NAMED_LINES, lineLabel, lineOfCompetitor, normaliseLabel } from './lines'

const BALLOT_DAYS = {
  '2004': ['06-06', '06-13', '06-20', '06-27'],
  '2012': ['06-10', '06-24'],
  '2016': ['06-05', '06-19'],
  '2024': ['06-09', '06-23', '07-07'],
} as const

export function mayoraltyEditions(pair: MayoraltyPair): readonly (readonly string[])[] {
  if (pair.includes('2020')) return []
  return pair.split('-').map((year) => BALLOT_DAYS[year as keyof typeof BALLOT_DAYS].map((day) => `ro:local:${year}:${year}-${day}`))
}

// The local 2024 event registry assigns these contests to their own runoff/repeat.
// Every table includes the full territory roster, even on a day when only one UAT voted.
const EFFECTIVE_2024: Readonly<Record<string, string>> = { '6468': '2024-06-23', '116046': '2024-06-23', '63286': '2024-07-07' }

type Winner = { readonly key: string | null; readonly label: string }
type EditionPlace = { readonly name: string; readonly county: string | null; readonly winner: Winner | null; readonly annulled: boolean }
export type MayoraltyStatus = 'kept' | 'changed' | 'incomparable' | 'missing'
export type MayoraltyPlace = {
  readonly unmatched: boolean
  readonly siruta: string
  readonly name: string
  readonly county: string | null
  readonly before: Winner | null
  readonly after: Winner | null
  readonly status: MayoraltyStatus
  readonly annulled: boolean
}
export type MayoraltyCounts = Record<MayoraltyStatus, number>
export type MayoraltyComparison = ReturnType<typeof compareMayoralties>

const PARTY_CODES = new Set([...PARTY_ACRONYMS, ...NAMED_LINES])

/** A list with no reviewed line needs an identifiable single organisation before it can enter a flow. */
function isSinglePartyList(label: string, normalized: string): boolean {
  if (/\b(?:ALIANTA|COALITIA|BLOCUL)\b/u.test(normalized) || /[+&/]/u.test(label)) return false
  const words = normalized.toLowerCase().split(' ')
  if (words.length === 1) return true
  const members = words.filter((word) => PARTY_CODES.has(word))
  if (new Set(members).size > 1 || PARTY_CODES.has(words[words.length - 1])) return false
  const organisations = normalized.match(/\b(?:PARTIDUL|PARTIDA|UNIUNEA|FORUMUL|ASOCIATIA|FEDERATIA|MISCAREA|LIGA|GRUPAREA|FORMATIUNEA)\b/gu) ?? []
  return organisations.length === 1 && normalized.startsWith(`${organisations[0]} `)
}

function winnerOf(competitor: MayorTable['competitors'][number]): Winner {
  const label = ballotName(competitor.label)
  const unkeyedParty = !competitor.actorKey && (competitor.kind === 'party' || competitor.kind === 'minority_org')
  const line = lineOfCompetitor(unkeyedParty ? { ...competitor, kind: 'list' } : competitor)
  if (line === 'ind') return { key: 'ind', label }
  if (line !== 'other') return { key: line, label: lineLabel(line) }

  const name = normaliseLabel(competitor.label)
  // An unlinked coalition has no reviewed cross-election identity. Ordinary ballot
  // names retain their own line, including small parties outside the chart palette.
  if (!name || (competitor.kind === 'list' && !isSinglePartyList(competitor.label, name)) || competitor.kind === 'ballot_option') return { key: null, label }
  return { key: `party:${competitor.actorKey ?? name.toLowerCase().replace(/ /gu, '-')}`, label }
}

function editionPlaces(tables: readonly MayorTable[]) {
  const places = new Map<string, EditionPlace>()
  const unmatched = new Set<string>()
  for (const table of [...tables].sort((a, b) => a.occurrenceKey.localeCompare(b.occurrenceKey))) {
    for (const key of table.unmatched.placeKeys) unmatched.add(key.slice(4))
    const date = table.occurrenceKey.slice(-10)
    const derived = date.startsWith('2024-')
    const column = derived ? 'leader' : 'awarded'
    const defaultQuality = table.qualityDefaults.find((q) => q.column === column)
    const exceptions = new Map(table.qualityExceptions.filter(({ quality }) => quality.column === column).map(({ placeIndex, quality }) => [placeIndex, quality]))
    const winners = table.competitors.map(winnerOf)
    table.siruta.forEach((siruta, i) => {
      const previous = places.get(siruta)
      const quality = exceptions.get(i) ?? defaultQuality
      const annulled = quality?.issues.includes('CONTAINS_ANNULLED_CONTEST') === true
      const index = table[column][i]
      const applicable = !derived || date === (EFFECTIVE_2024[siruta] ?? '2024-06-09')
      const eligible = quality && !annulled && applicable && (!derived || (table.tied[i] === false && quality.finality === 'final'))
      const winner = eligible && index != null ? winners[index] : null
      places.set(siruta, {
        name: table.name[i], county: table.countyCode[i] ?? null,
        winner: winner ?? previous?.winner ?? null, annulled: annulled || previous?.annulled === true,
      })
    })
  }
  return { places, unmatched }
}

function statusOf(before: Winner | null, after: Winner | null): MayoraltyStatus {
  if (!before || !after) return 'missing'
  if (before.key === null || after.key === null || (before.key === 'ind' && after.key === 'ind')) return 'incomparable'
  return before.key === after.key ? 'kept' : 'changed'
}

const emptyCounts = (): MayoraltyCounts => ({ kept: 0, changed: 0, incomparable: 0, missing: 0 })

export function compareMayoralties(beforeDays: readonly MayorTable[], afterDays: readonly MayorTable[]) {
  const before = editionPlaces(beforeDays)
  const after = editionPlaces(afterDays)
  const unmatched = new Set([...before.unmatched, ...after.unmatched])
  // The citywide office is general_mayor. Only the sectors have ordinary mayoralties.
  unmatched.delete(BUCHAREST_MUNICIPALITY_SIRUTA)
  const codes = new Set([...before.places.keys(), ...after.places.keys(), ...unmatched])
  codes.delete(BUCHAREST_MUNICIPALITY_SIRUTA)
  const places: MayoraltyPlace[] = []
  const counties = new Map<string, MayoraltyCounts>()
  const totals = emptyCounts()
  for (const siruta of codes) {
    const earlier = before.places.get(siruta)
    const later = after.places.get(siruta)
    const first = earlier?.winner ?? null
    const last = later?.winner ?? null
    const historical = unmatched.has(siruta)
    const status = historical ? 'missing' : statusOf(first, last)
    const county = later?.county ?? earlier?.county ?? afterDays[0]?.requestedCountyCode ?? beforeDays[0]?.requestedCountyCode ?? null
    places.push({ siruta, unmatched: historical, name: placeName(later?.name ?? earlier?.name ?? siruta), county, before: first, after: last, status, annulled: !!(earlier?.annulled || later?.annulled) })
    totals[status]++
    if (county) {
      const counts = counties.get(county) ?? emptyCounts()
      counts[status]++
      counties.set(county, counts)
    }
  }
  return { places, counties, totals, unmatched: unmatched.size }
}

export function keptShare(counts: MayoraltyCounts | undefined): number | null {
  if (!counts || counts.kept + counts.changed === 0) return null
  return counts.kept / (counts.kept + counts.changed)
}

type Flow = { readonly from: string; readonly to: string; count: number }
const NAMED_FLOW_LINES = 6

/** Rank by appearances at both ends of comparable transitions, then fold and re-sum the tails. */
export function mayorFlows(places: readonly MayoraltyPlace[], limit = NAMED_FLOW_LINES): Flow[] {
  const transitions: [string, string][] = []
  const appearances = new Map<string, number>()
  for (const { status, before, after } of places) {
    if ((status !== 'kept' && status !== 'changed') || !before?.key || !after?.key) continue
    transitions.push([before.key, after.key])
    for (const key of [before.key, after.key]) appearances.set(key, (appearances.get(key) ?? 0) + 1)
  }
  const top = new Set([...appearances].sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'ro')).slice(0, limit).map(([key]) => key))
  const flows = new Map<string, Flow>()
  for (const [first, last] of transitions) {
    const from = top.has(first) ? first : 'other'
    const to = top.has(last) ? last : 'other'
    const key = JSON.stringify([from, to])
    const flow = flows.get(key) ?? { from, to, count: 0 }
    flow.count++
    flows.set(key, flow)
  }
  return [...flows.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from, 'ro') || a.to.localeCompare(b.to, 'ro'))
}
