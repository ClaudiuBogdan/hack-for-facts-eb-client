import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ElectionEvent, ElectionOccurrence, ElectionResult } from '@/schemas/elections-catalog'
import { contest, day, event, result, turnout, votes } from '../../test/catalog-fixtures'
import type { MayoraltyEdition } from '../../analytics/lib/mayoralties'
import type * as Lines from '../../analytics/lib/lines'
import { leaderOf, leadingSource, mayorCountsOf, mayorRowsOf, questionSource, sourcesOf, viewOf, type ViewSource } from './election-views'

/** The language of the response being written: the test build itself translates nothing. */
const response = vi.hoisted(() => ({ language: 'ro' }))
vi.mock('../../analytics/lib/lines', async (importOriginal) => {
  const lines = await importOriginal<typeof Lines>()
  return { ...lines, lineLabel: (line: Lines.Line) => (line === 'ind' && response.language === 'en' ? 'Independents' : lines.lineLabel(line)) }
})

afterEach(() => {
  response.language = 'ro'
})

const occurrence = (family: string, year: number, date: string, extra: Partial<ElectionOccurrence>): ElectionOccurrence =>
  day(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })

const election = (family: ElectionEvent['family'], year: number, days: readonly (readonly [string, Partial<ElectionOccurrence>])[]): ElectionEvent =>
  event({ eventKey: `ro:${family}:${year}`, family, year, occurrences: days.map(([date, extra]) => occurrence(family, year, date, extra)) })

const offices = (...names: readonly string[]) => names.map((office) => ({ office, contests: 1, hasNationalTotals: false }))
const totals = (...names: readonly string[]) => names.map((office) => ({ office, contests: 42, hasNationalTotals: true }))

const president = (year: number, first: string, second?: string, status: ElectionOccurrence['status'] = 'held') =>
  election('presidential', year, [
    ...(second ? ([[second, { round: 'r2', kind: 'runoff', offices: offices('president') }]] as const) : []),
    [first, { offices: offices('president'), status }],
  ])

const keysOf = (sources: readonly ViewSource[]) => sources.map((source) => source.key)

describe('the results an election has', () => {
  it('reads each presidential round as its contest, in the order they were held, and leads with the last', () => {
    const elected = president(1996, '1996-11-03', '1996-11-17')
    const sources = sourcesOf(elected)
    expect(sources.map((source) => (source.kind === 'result' ? [source.round, source.target.contestKey] : null))).toEqual([
      [1, 'ro:presidential:1996:1996-11-03:president:national'],
      [2, 'ro:presidential:1996:1996-11-17:president:national'],
    ])
    expect(leadingSource(elected, sources, {})?.day.ballotDate).toBe('1996-11-17')
    // One annulled round is all 2024 has.
    expect(leadingSource(president(2024, '2024-11-24', undefined, 'annulled'), sourcesOf(president(2024, '2024-11-24', undefined, 'annulled')), {})?.day.status).toBe('annulled')
  })

  it('reads a parliament’s chambers as country totals, and leads with the one the address names', () => {
    const parliament = election('parliamentary', 2024, [['2024-12-01', { offices: totals('chamber', 'senate') }]])
    const sources = sourcesOf(parliament)
    expect(sources.map((source) => (source.kind === 'result' ? [source.office, source.target.contestKey, source.target.jurisdiction.placeKey] : null))).toEqual([['chamber', null, 'national'], ['senate', null, 'national']])
    expect(leadingSource(parliament, sources, {})?.office).toBe('chamber')
    expect(leadingSource(parliament, sources, { total: 'senate' })?.office).toBe('senate')
    // An office the election does not serve leaves its own result leading.
    expect(leadingSource(parliament, sources, { total: 'mayor' })?.office).toBe('chamber')
  })

  it('leads a counted local election with its mayoralties, then the councils’ votes the country has', () => {
    const local = election('local', 2024, [
      ['2024-06-09', { offices: [...totals('mayor', 'local_council', 'county_council', 'county_council_president'), ...offices('general_mayor')] }],
      ['2024-07-07', { kind: 'repeat', offices: totals('mayor') }],
    ])
    const sources = sourcesOf(local)
    expect(keysOf(sources)).toEqual(['mayoralties', 'county_council', 'local_council', 'mayor', 'county_council_president'])
    expect(sources.every((source) => source.day.ballotDate === '2024-06-09')).toBe(true)
    expect(leadingSource(local, sources, {})?.kind).toBe('mayoralties')
    expect(leadingSource(local, sources, { total: 'mayor' })?.kind).toBe('mayoralties')
    expect(leadingSource(local, sources, { total: 'local_council' })?.key).toBe('local_council')
  })

  it('finds an old local election’s country totals on whichever day serves them', () => {
    const local = election('local', 1992, [['1992-02-09', { offices: [] }], ['1992-02-23', { round: 'r2', kind: 'runoff', offices: totals('county_council', 'local_council', 'mayor') }]])
    const sources = sourcesOf(local)
    expect(keysOf(sources)).toEqual(['mayors-seats', 'county_council', 'local_council'])
    expect(leadingSource(local, sources, {})?.day.ballotDate).toBe('1992-02-23')
  })

  it('counts an old edition’s mayors on its last day, which carries the whole allocation, and its votes on the first', () => {
    // On 4 June 2000 the first round had settled 706 of 2,954 mayoralties.
    const local = election('local', 2000, [['2000-06-04', { offices: totals('mayor') }], ['2000-06-18', { round: 'r2', kind: 'runoff', offices: totals('mayor') }]])
    const sources = sourcesOf(local)
    expect(sources.map((source) => [source.key, source.day.ballotDate])).toEqual([['mayors-seats', '2000-06-18'], ['mayor', '2000-06-04']])
    expect(leadingSource(local, sources, {})?.day.ballotDate).toBe('2000-06-18')
  })

  it('has nothing for the whole country in by-elections, though a repeated ballot claims a total', () => {
    expect(sourcesOf(election('local', 2025, [['2025-05-04', { round: 'r1', kind: 'partial', offices: offices('mayor') }]]))).toEqual([])
    const repeat = election('local', 2008, [['2008-06-01', { offices: offices('mayor') }], ['2008-06-29', { kind: 'repeat', offices: totals('mayor') }]])
    expect(sourcesOf(repeat)).toEqual([])
    expect(leadingSource(repeat, [], {})).toBeNull()
  })

  it('takes a referendum’s questions from its contests, a local one with its place', () => {
    const vote = election('referendum', 2026, [['2026-06-14', { offices: offices('referendum:q1') }]])
    expect(sourcesOf(vote)).toEqual([])
    const asked = contest({ contestKey: 'ro:referendum:2026:2026-06-14:referendum:q1:uat:119251', occurrenceKey: 'ro:referendum:2026:2026-06-14', office: 'referendum:q1', ballotQuestion: 'Sunteți de acord?', jurisdiction: { placeKey: 'uat:119251', placeType: 'uat', sirutaCode: '119251', countyCode: 'MS', name: 'COMUNA EXEMPLU', countyName: 'MUREȘ' } })
    const first = vote.occurrences[0]
    expect(first && questionSource(first, asked)).toMatchObject({ key: 'q1', question: 'Sunteți de acord?', place: asked.jurisdiction, target: { contestKey: asked.contestKey } })
    expect(first && questionSource(first, contest({ ...asked, jurisdiction: { ...asked.jurisdiction, placeType: 'national' } })).place).toBeNull()
  })
})

describe('who came first', () => {
  const chamber = sourcesOf(election('parliamentary', 2020, [['2020-12-06', { offices: totals('chamber') }]]))[0]
  const total = (tallies: ElectionResult['tallies']) => {
    if (chamber?.kind !== 'result') throw new Error('no chamber')
    return leaderOf(viewOf(chamber, result({ tallies, race: null })))
  }
  const psd = votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00')
  const plus = votes('ALIANȚA USR PLUS', '40', '40.00')

  it('is said of a country total by its own votes, an alliance by its printed name', () => {
    expect(total([plus, psd])).toMatchObject({ kind: 'first', first: { name: 'PSD' }, second: { name: 'Alianța USR PLUS' }, gapVotes: 20 })
    const leader = total([plus, psd])
    expect(leader?.kind === 'first' ? leader.gapPoints?.toFixed(4) : null).toBe('0.2000')
  })

  it('is a tie at equal votes', () => {
    expect(total([psd, votes('ALIANȚA USR PLUS', '60', '40.00')])).toEqual({ kind: 'tie' })
  })

  it.each([
    ['a count is partial', [psd, { ...plus, geographicCompleteness: 'partial' as const }]],
    ['the first count is a known defect', [{ ...psd, status: 'SUSPECT' as const }, plus]],
    ['the second count is a known defect', [psd, { ...plus, status: 'SUSPECT' as const }]],
    ['the first are the independents together', [votes({ kind: 'independents_bucket', label: 'INDEPENDENȚI' }, '90', '60.00'), plus]],
    ['there is one row', [psd]],
    ['any count is a known defect', [psd, plus, votes('LISTA A', '1', '1.00', { status: 'SUSPECT' })]],
    ['the counts are of different voters', [psd, { ...plus, countedPopulation: 'linked_only' as const }]],
    ['one count includes the votes from abroad and another does not', [{ ...psd, includesDiaspora: true }, { ...plus, includesDiaspora: false }]],
  ])('is not said where %s', (_reason, tallies) => {
    expect(total(tallies)).toBeNull()
  })

  it('is said over an incomplete list only where the votes left unlisted could not change the order', () => {
    const unnamed = [psd, { ...plus, issues: ['INCOMPLETE_BALLOT_ROSTER'] }]
    const over = (valid: Parameters<typeof turnout>[2] | null, value = '100') => {
      if (chamber?.kind !== 'result') throw new Error('no chamber')
      return leaderOf(viewOf(chamber, result({ tallies: unnamed, race: null, turnout: valid === null ? [] : [turnout('valid', value, valid)] })))
    }
    expect(over({})).toMatchObject({ kind: 'first', first: { name: 'PSD' } })
    // Any vote left unlisted is somebody the source does not name; more votes listed than valid ones cannot be read.
    expect(over({}, '101')).toBeNull()
    expect(over({}, '99')).toBeNull()
    expect(over(null)).toBeNull()
    expect(over({ status: 'SUSPECT' })).toBeNull()
  })

  it('is not said of an annulled round, and a contest keeps the server’s own order', () => {
    const [round] = sourcesOf(president(2024, '2024-11-24', undefined, 'annulled'))
    const [held] = sourcesOf(president(2019, '2019-11-10'))
    if (round?.kind !== 'result' || held?.kind !== 'result') throw new Error('no round')
    expect(leaderOf(viewOf(round, result()))).toBeNull()
    expect(leaderOf(viewOf(held, result()))).toMatchObject({ kind: 'first', gapVotes: 540 })
    // Without the server's race a contest names nobody, whatever its rows say.
    expect(leaderOf(viewOf(held, result({ race: null })))).toBeNull()
  })

  it('reads a list’s mayoralties as its seats, and never says one person received them', () => {
    const local = election('local', 2000, [['2000-06-04', { offices: totals('mayor') }], ['2000-06-18', { round: 'r2', kind: 'runoff', offices: totals('mayor') }]])
    const [seated, voted] = sourcesOf(local)
    const seat = (label: string, value: string) => votes(label, value, null, { measure: 'mandates', allocationPhase: 'final' })
    if (seated?.kind !== 'result' || voted?.kind !== 'result') throw new Error('no mayors')
    const won = viewOf(seated, result({ tallies: [seat('PARTIDUL DEMOCRAT', '482'), seat('PARTIDUL DEMOCRAȚIEI SOCIALE DIN ROMÂNIA', '1050')], race: null, turnout: [] }))
    expect(won.rows.map(({ seats: held, awarded }) => [held, awarded])).toEqual([[1050, false], [482, false]])
    expect(leaderOf(won)).toMatchObject({ kind: 'first', first: { seats: 1050 } })
    // The votes' day has its own unfinished count of mayors: left out, beside the finished one.
    const first = viewOf(voted, result({ tallies: [votes('PARTIDUL DEMOCRAT', '100', '60.00'), seat('PARTIDUL DEMOCRAT', '96')], race: null }))
    expect(first.rows.map(({ votes: count, seats: held, awarded }) => [count, held, awarded])).toEqual([[100, null, false]])
  })

  it('leaves the count of town halls, and what qualifies it, out of the votes for the mayors', () => {
    const local = election('local', 2024, [['2024-06-09', { offices: totals('mayor', 'county_council') }]])
    const mayors = sourcesOf(local).find((source) => source.key === 'mayor')
    if (mayors?.kind !== 'result') throw new Error('no votes for mayors')
    const bucket = { kind: 'independents_bucket' as const, label: '~independent' }
    const flawed = { measure: 'mandates' as const, allocationPhase: 'final' as const, status: 'SUSPECT' as const }
    const { rows } = viewOf(mayors, result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00'), votes('PARTIDUL SOCIAL DEMOCRAT', '5', null, flawed), votes(bucket, '40', '40.00'), votes(bucket, '3', null, flawed)], race: null }))
    expect(rows.map(({ name, seats: held, suspect }) => [name, held, suspect])).toEqual([['PSD', null, false], ['Independenți', null, false]])
  })

  it('keeps the notes of the votes for the mayors to the votes shown', () => {
    const local = election('local', 2024, [['2024-06-09', { offices: totals('mayor') }]])
    const mayors = sourcesOf(local).find((source) => source.key === 'mayor')
    if (mayors?.kind !== 'result') throw new Error('no votes for mayors')
    const flawed = votes('PARTIDUL SOCIAL DEMOCRAT', '5', null, { measure: 'mandates', allocationPhase: 'final', status: 'SUSPECT' })
    expect(viewOf(mayors, result({ tallies: [psd, plus, flawed], race: null })).result?.tallies).toEqual([psd, plus])
  })

  it('is said of seats where no votes are served', () => {
    const seats = (label: string, value: string) => votes(label, value, null, { measure: 'mandates', allocationPhase: 'final' })
    const view = chamber?.kind === 'result' ? viewOf(chamber, result({ tallies: [seats('FRONTUL SALVĂRII NAȚIONALE', '263'), seats('LISTA B', '29')], race: null })) : null
    expect(view?.measure).toBe('seats')
    expect(view && leaderOf(view)).toMatchObject({ kind: 'first', first: { name: 'FSN', seats: 263 }, gapVotes: null })
  })
})

describe('the mayoralties', () => {
  const place = (key: string, label: string, county = 'CJ') => ({ name: 'X', county, winner: { key, label, families: [key] }, winnerIssues: [], annulled: false, rankingWithheld: false })
  const edition = (winners: readonly (readonly [string, string, number])[], missing = 0): MayoraltyEdition => {
    const places = winners.flatMap(([key, label, count]) => Array.from({ length: count }, () => place(key, label)))
    const none = Array.from({ length: missing }, () => ({ ...place('x', 'X'), winner: null }))
    return { places: new Map([...places, ...none].map((item, index) => [String(index), item])), unmatched: new Set<string>() } as unknown as MayoraltyEdition
  }

  it('are counted by list, the lists without a line together, and add up', () => {
    const counts = mayorCountsOf(edition([['psd', 'PSD', 5], ['pnl', 'PNL', 3], ['ind', 'Independenți', 2], ['lista-a', 'Lista A', 1], ['lista-b', 'Lista B', 1]], 1))
    expect(counts).toMatchObject({ counted: 12, missing: 1 })
    const rows = mayorRowsOf(counts)
    expect(rows.map(({ name, seats }) => [name, seats])).toEqual([['PSD', 5], ['PNL', 3], ['Independenți', 2], ['Alte liste', 2]])
    expect(rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)).toBe(counts.counted)
    // Several people, never one: neither can come first.
    expect(rows.filter((row) => row.bucket).map((row) => row.name)).toEqual(['Independenți', 'Alte liste'])
  })

  it.each([['ro', 'en', 'Independents'], ['en', 'ro', 'Independenți']])('counted once for a page in %s, name the independents in the language of the page in %s', (first, second, independents) => {
    response.language = first
    const counts = mayorCountsOf(edition([['psd', 'PSD', 50], ['ind', 'Ana Exemplu', 43]]))
    response.language = second
    expect(mayorRowsOf(counts).map(({ name, seats }) => [name, seats])).toEqual([['PSD', 50], [independents, 43]])
    // The counts are kept for every page, so they hold no word of one language.
    expect(JSON.stringify(counts)).not.toMatch(/Independ/u)
  })

  it('travel as plain data', () => {
    const counts = mayorCountsOf(edition([['psd', 'PSD', 5], ['pnl', 'PNL', 3]]))
    expect(JSON.parse(JSON.stringify(counts))).toEqual(counts)
  })
})
