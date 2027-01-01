import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import type { ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { mayoraltyEditionQueryOptions } from '../../analytics/api/elections-analytics-api'
import { fetchEditionResults, fetchElectionContests, fetchElectionEventsPage, fetchElectionResult } from '../../api/elections-catalog-api'
import { contest, day, event, independent, pageOf, result, votes } from '../../test/catalog-fixtures'
import { useEditions } from './use-editions'
import { useElectionViews } from './use-election-views'
import { seedKeyOfSource, sourcesOf } from '../lib/election-views'

vi.mock('../../api/elections-catalog-api', () => ({
  fetchElectionEventsPage: vi.fn(),
  fetchElectionEvent: vi.fn(),
  fetchElectionContests: vi.fn(),
  fetchElectionContest: vi.fn(),
  fetchElectionResult: vi.fn(),
  fetchEditionResults: vi.fn(),
}))
const readEdition = vi.hoisted(() => vi.fn())
vi.mock('../../analytics/api/elections-analytics-api', () => ({
  mayoraltyEditionQueryOptions: vi.fn((year: string) => ({ queryKey: ['mayoralties', year], queryFn: () => readEdition(year), retry: false })),
  fetchReferendums: vi.fn(async () => ({
    c_r2019a: { ballotQuestion: 'Întrebarea?' },
    n_r2019a: { tallies: [{ measure: 'votes', value: '86', share: { percent: '85.91' }, competitor: { kind: 'ballot_option', label: 'DA' } }, { measure: 'votes', value: '14', share: { percent: '14.09' }, competitor: { kind: 'ballot_option', label: 'NU' } }], turnout: [] },
  })),
}))

const election = (family: ElectionEvent['family'], year: number, days: readonly (readonly [string, Partial<ElectionOccurrence>])[]): ElectionEvent =>
  event({ eventKey: `ro:${family}:${year}`, family, year, occurrences: days.map(([date, extra]) => day(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })) })
const office = (name: string, hasNationalTotals = false) => [{ office: name, contests: 1, hasNationalTotals }]
const president = (year: number, dates: readonly string[], status: ElectionOccurrence['status'] = 'held') => election('presidential', year, dates.map((date, index) => [date, { round: index === 0 ? 'r1' : 'r2', kind: index === 0 ? 'general' : 'runoff', status, offices: office('president') }] as const))
const local = (year: number, kind: ElectionOccurrence['kind'] = 'general') => election('local', year, [[`${year}-06-09`, { kind, offices: office('mayor') }]])

const mayors = (...winners: readonly (readonly [string, number])[]) => ({
  places: new Map(winners.flatMap(([key, count]) => Array.from({ length: count }, (_, index) => [`${key}-${index}`, { county: 'CJ', winner: { key, label: key.toUpperCase(), families: [key] } }] as const))),
  unmatched: new Set(),
})

function hook<Result>(use: () => Result) {
  const queryClient = createTestQueryClient()
  return renderHook(use, { wrapper: ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> })
}

beforeEach(() => {
  vi.clearAllMocks()
  readEdition.mockResolvedValue(mayors(['psd', 3], ['pnl', 1]))
  vi.mocked(fetchElectionResult).mockResolvedValue(result())
})

describe('an election’s results', () => {
  const held = president(2019, ['2019-11-10', '2019-11-24'])

  it('open on the last round', async () => {
    const { result: hooked } = hook(() => useElectionViews({ event: held, search: {} }))
    expect(hooked.current.leading?.state).toBe('pending')
    await waitFor(() => expect(hooked.current.leading?.state).toBe('served'))
    expect(hooked.current.leading?.source.day.ballotDate).toBe('2019-11-24')
    expect(hooked.current.entries.map((entry) => entry.state)).toEqual(['served', 'served'])
  })

  it('never put the first round in the place of a last one that failed, or that the data has not', async () => {
    vi.mocked(fetchElectionResult).mockImplementation(async (target) => {
      if (target.occurrenceKey.endsWith('11-24')) throw new Error('down')
      return result()
    })
    const failed = hook(() => useElectionViews({ event: held, search: {} }))
    await waitFor(() => expect(failed.result.current.leading?.state).toBe('error'))
    expect(failed.result.current.entries[0]?.state).toBe('served')
    vi.mocked(fetchElectionResult).mockImplementation(async (target) => (target.occurrenceKey.endsWith('11-24') ? null : result()))
    const missing = hook(() => useElectionViews({ event: held, search: {} }))
    await waitFor(() => expect(missing.result.current.leading?.state).toBe('missing'))
  })

  it('stand on what the server read, only for the publication it was read under', async () => {
    const [, last] = sourcesOf(held)
    if (last?.kind !== 'result') throw new Error('no round')
    const seed = { results: [{ key: seedKeyOfSource(last), result: result() }] }
    expect(hook(() => useElectionViews({ event: held, search: {}, seed })).result.current.leading?.state).toBe('served')
    const republished = { ...held, publication: { activatedAt: '2026-12-22T00:00:00.000Z' } }
    expect(hook(() => useElectionViews({ event: republished, search: {}, seed })).result.current.leading?.state).toBe('pending')
  })

  it('are a referendum’s questions, once they are read', async () => {
    const vote = election('referendum', 2019, [['2019-05-26', { offices: office('referendum:q1') }]])
    const question = contest({ contestKey: 'ro:referendum:2019:2019-05-26:referendum:q1:national', occurrenceKey: 'ro:referendum:2019:2019-05-26', office: 'referendum:q1', ballotQuestion: 'Întrebarea?', jurisdiction: { placeKey: 'national', placeType: 'national', sirutaCode: null, countyCode: null, name: null, countyName: null } })
    vi.mocked(fetchElectionContests).mockResolvedValue(pageOf([question]))
    const { result: hooked } = hook(() => useElectionViews({ event: vote, search: {} }))
    expect(hooked.current).toMatchObject({ listing: 'pending', leading: null })
    await waitFor(() => expect(hooked.current.leading?.state).toBe('served'))
    expect(hooked.current.leading?.source).toMatchObject({ key: 'q1', question: 'Întrebarea?' })
    vi.mocked(fetchElectionContests).mockRejectedValue(new Error('down'))
    const failed = hook(() => useElectionViews({ event: vote, search: {} }))
    await waitFor(() => expect(failed.result.current.listing).toBe('error'))
  })

  it('show the server’s counted mayoralties while the browser reads their table', async () => {
    readEdition.mockReturnValue(new Promise(() => undefined))
    const mayorsSeed = { lines: [{ key: 'psd', line: 'psd' as const, name: 'PSD', value: 7 }], rest: 0, counted: 7, missing: 0 }
    const { result: hooked } = hook(() => useElectionViews({ event: local(2024), search: {}, seed: { results: [], mayors: mayorsSeed } }))
    expect(hooked.current.leading).toMatchObject({ state: 'served', view: { rows: [{ name: 'PSD', seats: 7 }] } })
    expect(hooked.current.edition).toBeUndefined()
  })
})

describe('the strip of years', () => {
  const rounds = [president(2024, ['2024-11-24'], 'annulled'), president(2019, ['2019-11-10', '2019-11-24']), president(1996, ['1996-11-03', '1996-11-17'])]
  const runoff = (name: string, percent: string) => result({ tallies: [votes(independent(name), '60', percent), votes('PARTIDUL SOCIAL DEMOCRAT', '40', '40.00')] })

  it('reads every deciding round in one request, oldest first, and names nobody in an annulled year', async () => {
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf(rounds) as never)
    vi.mocked(fetchEditionResults).mockResolvedValue([runoff('ANA EXEMPLU', '54.41'), runoff('ION EXEMPLU', '66.09'), runoff('DAN EXEMPLU', '22.94')])
    const { result: hooked } = hook(() => useEditions(rounds[1]!, true))
    await waitFor(() => expect(hooked.current.editions[0]?.state).toBe('first'))
    expect(fetchEditionResults).toHaveBeenCalledOnce()
    expect(vi.mocked(fetchEditionResults).mock.calls[0]?.[0].map((target) => target.occurrenceKey.slice(-10))).toEqual(['1996-11-17', '2019-11-24', '2024-11-24'])
    expect(hooked.current.editions.map(({ label, state, leader, part }) => [label, state, leader?.name, part?.toFixed(4)])).toEqual([['1996', 'first', 'Ana Exemplu', '0.5441'], ['2019', 'first', 'Ion Exemplu', '0.6609'], ['2024', 'annulled', undefined, undefined]])
  })

  it('keeps the years as links when its read fails, saying nothing of the results', async () => {
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf(rounds) as never)
    vi.mocked(fetchEditionResults).mockRejectedValue(new Error('down'))
    const { result: hooked } = hook(() => useEditions(rounds[1]!, true))
    await waitFor(() => expect(hooked.current.retry).not.toBeNull())
    expect(hooked.current.editions.map(({ label, state }) => [label, state])).toEqual([['1996', 'error'], ['2019', 'error'], ['2024', 'annulled']])
  })

  it('names who led a chamber’s seats without giving their share as one of votes', async () => {
    const chamber = election('parliamentary', 1990, [['1990-05-20', { offices: office('chamber', true) }]])
    const later = election('parliamentary', 1992, [['1992-09-27', { offices: office('chamber', true) }]])
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf([later, chamber]) as never)
    const seat = (label: string, value: string) => votes(label, value, null, { measure: 'mandates', allocationPhase: 'final' })
    vi.mocked(fetchEditionResults).mockResolvedValue([result({ tallies: [seat('FRONTUL SALVĂRII NAȚIONALE', '263'), seat('PARTIDUL NAȚIONAL LIBERAL', '29')], race: null }), result({ tallies: [votes('PARTIDUL SOCIAL DEMOCRAT', '60', '60.00'), votes('PARTIDUL NAȚIONAL LIBERAL', '40', '40.00')], race: null })])
    const { result: hooked } = hook(() => useEditions(later, true))
    await waitFor(() => expect(hooked.current.editions[0]?.state).toBe('first'))
    expect(hooked.current.editions.map(({ leader, part, bySeats }) => [leader?.name, part, bySeats])).toEqual([['FSN', null, true], ['PSD', 0.6, false]])
  })

  it('leaves by-elections out, their own page included, and says when the other years are unknown', async () => {
    const partial = election('parliamentary', 2014, [['2014-05-25', { kind: 'partial', offices: office('chamber', true) }]])
    const annulledFirst = election('local', 1998, [['1998-10-25', { kind: 'partial', status: 'annulled', offices: office('general_mayor') }], ['1998-11-08', { kind: 'runoff', offices: office('general_mayor') }]])
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf([partial, annulledFirst, local(2024)]) as never)
    const known = hook(() => useEditions(partial, true))
    await waitFor(() => expect(known.result.current.listing).toBe('ready'))
    expect(known.result.current.editions).toEqual([])
    const locals = hook(() => useEditions(local(2024), true))
    await waitFor(() => expect(locals.result.current.listing).toBe('ready'))
    expect(locals.result.current.editions.map((edition) => edition.year)).toEqual([2024])
    vi.mocked(fetchElectionEventsPage).mockRejectedValue(new Error('down'))
    const unknown = hook(() => useEditions(local(2024), true))
    expect(unknown.result.current.listing).toBe('pending')
    await waitFor(() => expect(unknown.result.current.listing).toBe('error'))
    expect(unknown.result.current.retry).not.toBeNull()
  })

  it('reads a local page’s own mayoralties first, the other four when told, and leaves by-elections out', async () => {
    const all = [local(2024), local(2020), local(2016), local(2012), local(2004), local(2021, 'partial')]
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf(all) as never)
    vi.mocked(fetchEditionResults).mockResolvedValue([])
    const queryClient = createTestQueryClient()
    const { result: hooked, rerender } = renderHook(({ others }) => useEditions(all[0]!, others), { initialProps: { others: false }, wrapper: ({ children }: { readonly children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider> })
    await waitFor(() => expect(hooked.current.editions[4]?.state).toBe('first'))
    expect(readEdition.mock.calls.map(([year]) => year)).toEqual(['2024'])
    expect(hooked.current.editions.map(({ label, state }) => [label, state])).toEqual([['2004', 'pending'], ['2012', 'pending'], ['2016', 'pending'], ['2020', 'pending'], ['2024', 'first']])
    rerender({ others: true })
    await waitFor(() => expect(hooked.current.editions.every((edition) => edition.state === 'first')).toBe(true))
    expect(hooked.current.editions[0]).toMatchObject({ leader: { name: 'PSD' }, part: 0.75 })
    expect(mayoraltyEditionQueryOptions).toHaveBeenCalled()
  })

  it('gives a referendum its leading answer, tells two of one year apart, and marks one place’s own', async () => {
    // The day's key is the event's key and the date, so a second referendum of one year carries its date twice.
    const vote = (key: string, year: number, date: string) => {
      const occurrenceKey = `${key}:${date}`
      const contestKey = `${occurrenceKey}:referendum:q1:${year === 2026 ? 'uat:119386' : 'national'}`
      const offices = [{ office: 'referendum:q1', contests: 1, contestKey }]
      return { ...election('referendum', year, [[date, { occurrenceKey, offices }]]), eventKey: key }
    }
    const all = [vote('ro:referendum:2026:2026-06-14', 2026, '2026-06-14'), vote('ro:referendum:2019', 2019, '2019-05-26'), vote('ro:referendum:2007', 2007, '2007-05-19'), vote('ro:referendum:2007:2007-11-25', 2007, '2007-11-25')]
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf(all) as never)
    const { result: hooked } = hook(() => useEditions(all[1]!, true))
    await waitFor(() => expect(hooked.current.editions.find((edition) => edition.year === 2019)?.state).toBe('first'))
    expect(hooked.current.editions.map(({ label, state }) => [label, state])).toEqual([['05.2007', 'none'], ['11.2007', 'none'], ['2019', 'first'], ['2026', 'local']])
    expect(hooked.current.editions[2]).toMatchObject({ leader: { name: 'Da' }, part: 0.8591 })
    expect(fetchEditionResults).not.toHaveBeenCalled()
  })

  it.each([
    ['ro:referendum:2024', 'local'],
    ['ro:referendum:2026:2026-06-14', 'local'],
    ['ro:referendum:2027', 'none'],
  ] as const)('knows the local referendums of an API that sends no contest key, and no other: %s', async (eventKey, state) => {
    const own = { ...election('referendum', 2026, [['2026-06-14', { offices: [{ office: 'referendum:q1', contests: 1 }] }]]), eventKey }
    const page = election('referendum', 2030, [['2030-06-14', { offices: [{ office: 'referendum:q1', contests: 1 }] }]])
    vi.mocked(fetchElectionEventsPage).mockResolvedValue(pageOf([own, page]) as never)
    const { result: hooked } = hook(() => useEditions(page, true))
    await waitFor(() => expect(hooked.current.listing).toBe('ready'))
    expect(hooked.current.editions.map((edition) => edition.state)).toEqual([state, 'none'])
  })
})
