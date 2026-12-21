import { describe, expect, it } from 'vitest'
import { countyMayorRacesResponseSchema } from '@/schemas/elections-results'
import fixture from './fixtures/local-2024-mayor-races.json'
import { candidateBins, closestRaces, countyRacesOf, leadersByKind, marginBins, raceSummary, type Race } from './races'

/** Cut from the dev API on 2026-11-28: Cluj's 81 mayor races and București's six sectors (independent labels replaced). */
const cluj = countyRacesOf([countyMayorRacesResponseSchema.parse(fixture.CJ)])

const race = (patch: Partial<Race>): Race => ({
  siruta: '1',
  place: 'A',
  leader: { line: 'psd', label: null, votes: 100 },
  runnerUp: { line: 'pnl', label: null, votes: 90 },
  candidates: 2,
  marginPoints: 5,
  marginVotes: 10,
  tied: false,
  ...patch,
})

describe('countyRacesOf', () => {
  it('reads every race of the county, with its place and the two most voted by line', () => {
    expect(cluj.races).toHaveLength(81)
    expect(cluj.withoutRace).toBe(0)
    expect(raceSummary(cluj.races)).toEqual({ races: 81, close: 8, gapUnknown: 0, solo: 3, meanCandidates: 296 / 81 })
    expect(cluj).toMatchObject({ withoutRace: 0, annulled: 0 })
  })

  it('preserves the fixture’s name-free ballot labels', () => {
    const sides = cluj.races.flatMap((item) => [item.leader, item.runnerUp ?? item.leader])
    expect(sides.filter((side) => side.line === 'ind').every((side) => side.label === 'Independent')).toBe(true)
    expect(JSON.stringify(cluj)).not.toContain('INDEPENDENT')
    expect(sides.filter((side) => side.line === 'other').every((side) => typeof side.label === 'string' && side.label.length > 0)).toBe(true)
  })

  it('reads the pages of a county in order, as one list', () => {
    const page = countyMayorRacesResponseSchema.parse(fixture.CJ)
    const [first, second] = [page.electionContests.items.slice(0, 50), page.electionContests.items.slice(50)]
    const races = countyRacesOf([
      { electionContests: { ...page.electionContests, items: first, hasMore: true } },
      { electionContests: { ...page.electionContests, items: second, hasMore: false } },
    ]).races
    expect(races).toHaveLength(81)
    expect(races.map((item) => item.siruta)).toEqual(page.electionContests.items.map((item) => item.jurisdiction.sirutaCode))
  })

  it('counts a contest without a race, and an annulled count, apart: never a race of zero votes, never a decided race', () => {
    const page = countyMayorRacesResponseSchema.parse(fixture.CJ)
    const [first, second] = page.electionContests.items
    if (!first || !second) throw new Error('fixture has no races')
    const result = countyRacesOf([
      { electionContests: { ...page.electionContests, items: [{ ...first, race: null }, { ...second, status: 'annulled' }, { ...second, status: 'annulled', race: null }] } },
    ])
    expect(result).toEqual({ races: [], withoutRace: 1, annulled: 2 })
  })

  it('writes the place and a list outside the named lines as a reader does', () => {
    const page = countyMayorRacesResponseSchema.parse(fixture.CJ)
    const first = page.electionContests.items.find((item) => item.race?.runnerUp)
    if (!first?.race?.runnerUp) throw new Error('fixture has no contested race')
    const list = { kind: 'list' as const, actorKey: null, label: 'PARTIDUL CIVIC MAGHIAR - MAGYAR POLGÁRI PÁRT' }
    const item = { ...first, jurisdiction: { ...first.jurisdiction, name: 'MUNICIPIUL CLUJ-NAPOCA' }, race: { ...first.race, leader: { ...first.race.leader, competitor: list } } }
    const result = countyRacesOf([{ electionContests: { ...page.electionContests, total: 1, items: [item] } }])
    expect(result.races[0]?.place).toBe('Municipiul Cluj-Napoca')
    expect(result.races[0]?.leader).toMatchObject({ line: 'other', label: 'Partidul Civic Maghiar - Magyar Polgári Párt' })
  })

  it('keeps only the independent’s printed name in reader casing, and no name for a bucket', () => {
    const page = countyMayorRacesResponseSchema.parse(fixture.CJ)
    const first = page.electionContests.items.find((item) => item.race?.runnerUp)
    if (!first?.race?.runnerUp) throw new Error('fixture has no contested race')
    const named = { kind: 'independent' as const, actorKey: 'ion-popescu-synthetic', label: 'ION POPESCU SYNTHETIC' }
    const item = { ...first, race: { ...first.race, leader: { ...first.race.leader, competitor: named }, runnerUp: { ...first.race.runnerUp, competitor: { ...named, kind: 'independents_bucket' as const } } } }
    const result = countyRacesOf([{ electionContests: { ...page.electionContests, items: [item] } }])
    expect(result.races[0]?.leader).toMatchObject({ line: 'ind', label: 'Ion Popescu Synthetic' })
    expect(result.races[0]?.runnerUp).toMatchObject({ line: 'ind', label: null })
    expect(JSON.stringify(result)).not.toMatch(/ion-popescu-synthetic/u)
  })
})

describe('the sections’ figures', () => {
  it('puts each contested race in its 5-point step by the most voted’s line, single candidates and ties apart', () => {
    const { bins, solo, ties } = marginBins([
      race({ marginPoints: 0.4 }),
      race({ marginPoints: 4.99, leader: { line: 'pnl', label: null, votes: 1 } }),
      race({ marginPoints: 100 }),
      race({ runnerUp: null, marginPoints: null, candidates: 1 }),
      race({ tied: true, marginPoints: 0 }),
    ])
    expect(bins).toHaveLength(20)
    expect(bins[0]).toEqual([
      { line: 'psd', value: 1, suspect: false },
      { line: 'pnl', value: 1, suspect: false },
    ])
    expect(bins[19]).toEqual([{ line: 'psd', value: 1, suspect: false }])
    expect({ solo, ties }).toEqual({ solo: 1, ties: 1 })
    // A runner-up without a gap in points: unknown, never a small gap.
    const unknownGap = [race({ marginPoints: null, marginVotes: 1 })]
    expect(marginBins(unknownGap).unknown).toBe(1)
    expect(marginBins(unknownGap).bins.flat()).toEqual([])
    expect(raceSummary(unknownGap)).toMatchObject({ close: 0, gapUnknown: 1 })
    expect(closestRaces(unknownGap, 10)).toEqual([])
    expect(marginBins(cluj.races).bins.flat().reduce((sum, row) => sum + row.value, 0)).toBe(78)
  })

  it('takes a wider step for narrow screens: ten 10-point steps, the same races counted', () => {
    const { bins, solo, ties } = marginBins([
      race({ marginPoints: 0.4 }),
      race({ marginPoints: 9.99, leader: { line: 'pnl', label: null, votes: 1 } }),
      race({ marginPoints: 10 }),
      race({ marginPoints: 100 }),
      race({ runnerUp: null, marginPoints: null, candidates: 1 }),
      race({ tied: true, marginPoints: 0 }),
    ], 10)
    expect(bins).toHaveLength(10)
    expect(bins[0]).toEqual([
      { line: 'psd', value: 1, suspect: false },
      { line: 'pnl', value: 1, suspect: false },
    ])
    expect(bins[1]).toEqual([{ line: 'psd', value: 1, suspect: false }])
    expect(bins[9]).toEqual([{ line: 'psd', value: 1, suspect: false }])
    expect({ solo, ties }).toEqual({ solo: 1, ties: 1 })
    expect(marginBins(cluj.races, 10).bins.flat().reduce((sum, row) => sum + row.value, 0)).toBe(78)
  })

  it('lists the closest races first, ties before any gap, and never a single candidate', () => {
    const rows = closestRaces([race({ place: 'B', marginPoints: 2 }), race({ place: 'T', tied: true, marginPoints: 0 }), race({ place: 'S', runnerUp: null, marginPoints: null }), race({ place: 'C', marginPoints: 0.5 })], 10)
    expect(rows.map((row) => row.place)).toEqual(['T', 'C', 'B'])
    expect(closestRaces(cluj.races, 10)[0]?.marginPoints).toBe(1.63)
  })

  it('counts races by how many ran, ten or more together', () => {
    const bins = candidateBins([race({ candidates: 1 }), race({ candidates: 3 }), race({ candidates: 12 }), race({ candidates: 10 })])
    expect(bins.map((bin) => bin.count)).toEqual([1, 0, 1, 0, 0, 0, 0, 0, 0, 2])
    expect(bins[9]?.label).toBe('10+')
    expect(candidateBins(cluj.races).reduce((sum, bin) => sum + bin.count, 0)).toBe(81)
  })

  it('splits the most voted by type of place, a place of unknown type counted apart', () => {
    const kinds = new Map([
      ['1', 'comuna'],
      ['2', 'resedinta'],
    ])
    const result = leadersByKind(
      [race({ siruta: '1' }), race({ siruta: '1', leader: { line: 'pnl', label: null, votes: 1 } }), race({ siruta: '2' }), race({ siruta: '9' }), race({ siruta: '1', tied: true, marginPoints: 0 })],
      kinds,
    )
    expect(result.ties).toBe(1)
    expect(result.kinds).toEqual([
      { kind: 'resedinta', rows: [{ line: 'psd', value: 1, suspect: false }] },
      { kind: 'comuna', rows: [{ line: 'psd', value: 1, suspect: false }, { line: 'pnl', value: 1, suspect: false }] },
    ])
    expect(result.unknown).toBe(1)
  })
})

describe('the Curse years', () => {
  it('names each year’s ballot day, and keeps only 2016 unranked', async () => {
    const { CURSE_YEAR_OCCURRENCE, isRankedYear } = await import('./races')
    expect(CURSE_YEAR_OCCURRENCE).toEqual({
      '2024': 'ro:local:2024:2024-06-09',
      '2020': 'ro:local:2020:2020-09-27',
      '2016': 'ro:local:2016:2016-06-05',
      '2012': 'ro:local:2012:2012-06-10',
      '2004b': 'ro:local:2004:2004-06-20',
      '2004a': 'ro:local:2004:2004-06-06',
    })
    expect(([2024, 2020, 2016, 2012, '2004b', '2004a'] as const).filter((year) => isRankedYear(year))).toEqual([2024, 2020, 2012, '2004b', '2004a'])
  })
})
