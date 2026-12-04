import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { countyRanks } from '@/features/statistics/lib/county-map'
import { voteShare, type ShareBasis } from './lines'
import { ballotName, placeName } from './display-name'

type Competitor = ElectionUatTable['competitors'][number]
export type LocalityMeasure = { readonly kind: 'turnout' | 'gap' } | { readonly kind: 'option'; readonly answer: 'da' | 'nu' } | {
  readonly kind: 'power'
  readonly actors: readonly string[]
  readonly candidate?: Competitor
}

const numberOf = (value: string | null | undefined) => value == null ? null : Number(value)

type VoteColumn = Pick<ElectionUatTable['actorVotes'][number], 'votes' | 'share'>

function sumColumn(columns: readonly VoteColumn[], field: keyof VoteColumn, index: number) {
  if (!columns.length) return null
  let sum = 0
  for (const column of columns) {
    const value = column[field][index]
    if (value == null) return null
    sum += Number(value)
  }
  return sum
}

export function localityRows(table: ElectionUatTable, measure: LocalityMeasure) {
  const actors = measure.kind === 'power' ? table.actorVotes.filter(({ actorKey }) => measure.actors.includes(actorKey)) : []
  const option = measure.kind === 'option' ? table.optionVotes[measure.answer === 'da' ? 0 : 1] : undefined
  const candidate = measure.kind === 'power' ? measure.candidate : undefined
  const matching = new Set(table.competitors.flatMap((c, i) =>
    candidate && c.kind === candidate.kind && c.actorKey === candidate.actorKey && c.label === candidate.label ? [i] : []))
  const defaults = new Map(table.qualityDefaults.map((q) => [q.column, q]))
  const exceptions = new Map(table.qualityExceptions.map(({ placeIndex, quality }) => [`${placeIndex}:${quality.column}`, quality]))
  const qualityAt = (index: number, column: string) => exceptions.get(`${index}:${column}`) ?? defaults.get(column)
  const columns = measure.kind === 'turnout' ? ['registered', 'voted', 'participationPercent']
    : measure.kind === 'gap' ? ['leader', 'runnerUp', 'leaderVotes', 'runnerUpVotes', 'marginVotes', 'marginPoints']
    // The server assigns the full vote set's quality (including the reported total) to each race column.
    : ['valid', 'leader', ...(actors.length ? actors.map((actor) => `actorVotes:${actor.actorKey}`) : ['runnerUp'])]
  return table.siruta.map((siruta, i) => {
    const leader = table.leader[i]
    const runner = table.runnerUp[i]
    const qualities = columns.map((column) => qualityAt(i, column))
    const annulled = qualityAt(i, 'leader')?.issues.includes('CONTAINS_ANNULLED_CONTEST') === true
      || qualities.some((q) => q?.issues.includes('CONTAINS_ANNULLED_CONTEST'))
    const unchecked = qualities.some((q) => q?.status === 'UNCHECKED' || q?.status === 'SUSPECT')
    const partial = qualities.some((q) => q?.completeness === 'partial')
    const provisional = qualities.some((q) => q?.finality === 'provisional')
    const valid = numberOf(table.valid[i])
    let votes = measure.kind === 'option' ? numberOf(option?.votes[i]) : sumColumn(actors, 'votes', i)
    if (votes === null && candidate && !actors.length) {
      if (leader != null && matching.has(leader)) votes = numberOf(table.leaderVotes[i])
      else if (runner != null && matching.has(runner)) votes = numberOf(table.runnerUpVotes[i])
    }
    const published = measure.kind === 'option' ? numberOf(option?.share[i]) : sumColumn(actors, 'share', i)
    const reported = measure.kind === 'power' ? numberOf(table.reportedVotes[i]) : null
    const share = voteShare(votes, published === null ? null : published / 100, reported)
    const percent = numberOf(table.participationPercent[i])
    const value = measure.kind === 'power' || measure.kind === 'option' ? share?.value ?? null
      : measure.kind === 'turnout' ? (percent === null ? null : percent / 100)
      : annulled || leader == null || runner == null ? null : numberOf(table.marginPoints[i])
    return {
      siruta, name: placeName(table.name[i]), county: table.countyCode[i], value, basis: share?.basis, votes, valid, voted: numberOf(table.voted[i]), registered: numberOf(table.registered[i]),
      issues: [...new Set(qualities.flatMap((q) => q?.issues ?? []))].filter((issue) => issue !== 'CONTAINS_ANNULLED_CONTEST'),
      reported, unchecked, provisional, partial, leaderVotes: numberOf(table.leaderVotes[i]), runnerVotes: numberOf(table.runnerUpVotes[i]),
      names: [leader, runner].flatMap((idx) => idx == null ? [] : [ballotName(table.competitors[idx].label)]).join(' / '),
      tied: table.tied[i] === true, single: table.competitorCount[i] === 1, annulled, marginVotes: numberOf(table.marginVotes[i]),
    }
  })
}

/** A rank only compares localities with a figure on the same basis in that scope. */
export function localityRanks(rows: readonly { readonly siruta: string; readonly county: string | null; readonly value: number | null; readonly basis?: ShareBasis }[], smallestFirst: boolean) {
  const comparable = rows.flatMap((row) => row.value === null ? [] : [{ code: row.siruta, county: row.county, basis: row.basis, value: smallestFirst ? -row.value : row.value }])
  const rank = (group: typeof comparable) => countyRanks(new Set(group.map((row) => row.basis)).size <= 1 ? group : [])
  const groups = new Map<string, typeof comparable>()
  for (const row of comparable) {
    if (!row.county) continue
    const group = groups.get(row.county)
    if (group) group.push(row)
    else groups.set(row.county, [row])
  }
  return { country: rank(comparable), counties: new Map([...groups].map(([county, group]) => [county, rank(group)])) }
}
