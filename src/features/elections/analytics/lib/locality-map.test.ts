import { describe, expect, it } from 'vitest'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { scopeCountiesResponseSchema } from '@/schemas/elections-results'
import { placeVoteShare, scopeCountiesOf } from './party-map'
import { localityRanks, localityRows } from './locality-map'

const table: ElectionUatTable = {
  office: 'president', occurrenceKey: 'example', publicationId: '1', requestedCountyCode: null,
  unmatched: { count: 2, placeKeys: ['uat:9998', 'uat:9999'] },
  siruta: ['1', '2', '3'], name: ['A', 'B', 'C'], countyCode: ['AB', 'CJ', 'CJ'],
  registered: ['100', null, '100'], voted: ['25', '0', '50'], valid: ['20', '10', null], participationPercent: ['22', '0', null],
  competitors: [{ kind: 'independent', actorKey: null, label: 'Exemplu A' }, { kind: 'independent', actorKey: null, label: 'Exemplu B' }],
  leader: [0, 1, null], runnerUp: [1, null, null], leaderVotes: ['12', '10', null], runnerUpVotes: ['8', null, null],
  marginPoints: ['20', null, null], marginVotes: ['4', null, null], competitorCount: [2, 1, null], tied: [false, false, null], awarded: [null, null, null],
  reportedVotes: ['20', '10', null], optionVotes: [], actorVotes: [{ actorKey: 'partid-exemplu', votes: ['0', null, '2'], share: ['0', null, null] }], qualityDefaults: [], qualityExceptions: [],
}
describe('Hartă locality measures', () => {
  it('Putere uses the selected actor’s served percentage and keeps absent votes or denominators missing', () => {
    expect(localityRows(table, { kind: 'power', actors: ['partid-exemplu'] }).map((row) => row.value)).toEqual([0, null, null])
  })
  it.each([
    { valid: '51', percent: '58.82', reported: '50', value: 0.5882, basis: 'published' },
    { valid: null, percent: null, reported: '50', value: 0.6, basis: 'reported' },
    { valid: '100', percent: null, reported: '50', value: 0.6, basis: 'reported' },
  ])('reads a locality’s share as the county map reads a county’s, for %o', ({ valid, percent, reported, value, basis }) => {
    const actorKey = 'partidul-social-democrat'
    const tally = (key: string, votes: string) => ({
      measure: 'votes', allocationPhase: 'none', status: 'VERIFIED', value: votes, competitor: { kind: 'party', actorKey: key, label: key },
    })
    const tallies = [{ ...tally(actorKey, '30'), share: percent === null ? null : { percent, denominator: valid } }, tally('partidul-national-liberal', '20')]
    const [county] = scopeCountiesOf('eu2024', scopeCountiesResponseSchema.parse({ counties: { total: 1, hasMore: false, items: [{ place: { countyCode: 'CJ' }, tallies }] } })).counties
    const countyShare = placeVoteShare(county, 'psd')
    expect(countyShare).toMatchObject({ value: expect.closeTo(value, 10), basis })
    const columns = { ...table, valid: [valid, null, null], reportedVotes: [reported, null, null], actorVotes: [{ actorKey, votes: ['30', null, null], share: [percent, null, null] }] }
    expect(localityRows(columns, { kind: 'power', actors: [actorKey] })[0]).toMatchObject(countyShare!)
  })
  it('withholds an unqualified party share despite a valid count', () => {
    const rows = localityRows({ ...table, valid: ['0', '10', '100'] }, { kind: 'power', actors: ['partid-exemplu'] })
    expect(rows[2]).toMatchObject({ votes: 2, value: null })
  })
  it('carries the vote set’s caveat into a reported share with a verified numerator', () => {
    const actorKey = 'partid-exemplu'
    const verified: ElectionUatTable['qualityDefaults'][number] = {
      column: `actorVotes:${actorKey}`, status: 'VERIFIED', completeness: 'complete', finality: 'final', coverageState: null, issues: [],
    }
    const aggregate = { ...verified, column: 'leader' }
    const [suspect, other] = localityRows({
      ...table,
      actorVotes: [{ actorKey, votes: ['5', '5', null], share: [null, null, null] }],
      qualityDefaults: [verified, aggregate],
      qualityExceptions: [{ placeIndex: 0, quality: { ...aggregate, status: 'SUSPECT', issues: ['VOTE_TOTAL_MISMATCH'] } }],
    }, { kind: 'power', actors: [actorKey] })
    expect(suspect).toMatchObject({ votes: 5, reported: 20, basis: 'reported', value: 0.25, unchecked: true, issues: ['VOTE_TOTAL_MISMATCH'] })
    expect(other).toMatchObject({ basis: 'reported', unchecked: false, issues: [] })
  })
  it('withholds a grouped party share when one of the requested vote columns is missing', () => {
    const group = { ...table, actorVotes: [...table.actorVotes, { actorKey: 'lista-exemplu', votes: [null, '5', '7'], share: [null, '50', null] }] }
    const rows = localityRows(group, { kind: 'power', actors: ['partid-exemplu', 'lista-exemplu'] })
    expect(rows.map((row) => row.votes)).toEqual([null, null, 9])
  })
  it('combines grouped served percentages and uses the reported basis if one is withheld', () => {
    const group = { ...table, reportedVotes: ['50', '50', null], actorVotes: [
      { actorKey: 'lista-a', votes: ['6', '6', '6'], share: ['11.9', '11.9', '11.9'] },
      { actorKey: 'lista-b', votes: ['2', '2', '2'], share: ['4', null, null] },
    ] }
    const rows = localityRows(group, { kind: 'power', actors: ['lista-a', 'lista-b'] })
    expect(rows.map(({ value, basis }) => [value, basis])).toEqual([[expect.closeTo(0.159), 'published'], [0.16, 'reported'], [null, undefined]])
  })
  it('keeps printed zero and withheld referendum shares even with reported totals', () => {
    const ballot = { ...table, actorVotes: [], optionVotes: [
      { label: 'Da', votes: ['0', '6', null], share: ['0', null, null] },
      { label: 'Nu', votes: ['20', '4', null], share: ['100', null, null] },
    ] }
    expect(localityRows(ballot, { kind: 'option', answer: 'da' }).map(({ votes, value }) => [votes, value])).toEqual([[0, 0], [6, null], [null, null]])
  })
  it('matches an independent only by exact ballot identity on either served race side', () => {
    expect(localityRows(table, { kind: 'power', actors: [], candidate: table.competitors[1] }).map((row) => row.value)).toEqual([0.4, 1, null])
  })
  it('Prezență preserves both counts and uses only the served rate', () => {
    const rows = localityRows(table, { kind: 'turnout' })
    expect(rows.map((row) => row.value)).toEqual([0.22, 0, null])
    expect(rows[2]).toMatchObject({ voted: 50, registered: 100 })
  })
  it('Diferențe preserves the served margin and distinguishes single, tied and unranked races', () => {
    const rows = localityRows(table, { kind: 'gap' })
    expect(rows.map((row) => [row.value, row.single])).toEqual([[20, false], [null, true], [null, false]])
    expect(localityRows({ ...table, marginPoints: ['0', null, null], tied: [true, false, null] }, { kind: 'gap' })[0]).toMatchObject({ value: 0, tied: true })
  })
})

it('ranks comparable mapped readings in their own county and country, with ties and mixed bases', () => {
  const rows = [
    { siruta: '1', county: 'AB', value: 0.3, basis: 'reported' as const },
    { siruta: '2', county: 'AB', value: 0.3, basis: 'reported' as const },
    { siruta: '3', county: 'CJ', value: 0.6, basis: 'published' as const },
  ]
  const scoped = localityRanks(rows, false)
  expect(scoped.country.size).toBe(0)
  expect([...scoped.counties.get('AB')!.values()]).toEqual([1, 1])
  const same = localityRanks(rows.map((row) => ({ ...row, basis: undefined })), false)
  expect([...same.country.values()]).toEqual([1, 2, 2])
})

it('applies the quality exception for the selected column and carries the counts used by each reading', () => {
  const quality = { column: 'actorVotes:partid-exemplu', status: 'SUSPECT' as const, completeness: 'partial' as const, finality: 'final' as const, coverageState: null, issues: [] }
  const rows = localityRows({ ...table, qualityDefaults: [quality], qualityExceptions: [{ placeIndex: 1, quality: { ...quality, status: 'VERIFIED', completeness: 'complete' } }] },
    { kind: 'power', actors: ['partid-exemplu'] })
  expect(rows[0]).toMatchObject({ unchecked: true, partial: true, reported: 20, votes: 0 })
  expect(rows[1]).toMatchObject({ unchecked: false, partial: false })
  expect(localityRows(table, { kind: 'gap' })[0]).toMatchObject({ leaderVotes: 12, runnerVotes: 8 })
})
