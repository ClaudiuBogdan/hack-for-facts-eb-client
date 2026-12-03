import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { voteShare } from './lines'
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
  const annulledDefault = table.qualityDefaults.find((q) => q.column === 'leader')?.issues.includes('CONTAINS_ANNULLED_CONTEST') === true
  const overrides = new Map(table.qualityExceptions.filter(({ quality }) => quality.column === 'leader')
    .map(({ placeIndex, quality }) => [placeIndex, quality.issues.includes('CONTAINS_ANNULLED_CONTEST')]))
  return table.siruta.map((siruta, i) => {
    const leader = table.leader[i]
    const runner = table.runnerUp[i]
    const annulled = overrides.get(i) ?? annulledDefault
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
      names: [leader, runner].flatMap((idx) => idx == null ? [] : [ballotName(table.competitors[idx].label)]).join(' / '),
      tied: table.tied[i] === true, single: table.competitorCount[i] === 1, annulled, marginVotes: numberOf(table.marginVotes[i]),
    }
  })
}
