import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import type { ElectionContestsSearch, ElectionEvent, ElectionOccurrence } from '@/schemas/elections-catalog'
import { contest as contestOf, day as dayOf, event as eventOf, pageOf, result as resultOf } from '../test/catalog-fixtures'

const { fetchElectionEvent, fetchElectionContests, fetchElectionContest, fetchElectionResult, readMayoraltyEdition, loggerError } = vi.hoisted(() => ({
  fetchElectionEvent: vi.fn(),
  fetchElectionContests: vi.fn(),
  fetchElectionContest: vi.fn(),
  fetchElectionResult: vi.fn(),
  readMayoraltyEdition: vi.fn(),
  loggerError: vi.fn(),
}))

vi.mock('./elections-catalog-api', () => ({ fetchElectionEvent, fetchElectionContests, fetchElectionContest, fetchElectionResult }))
vi.mock('../analytics/api/elections-analytics-api', () => ({ readMayoraltyEdition }))
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: loggerError, warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}))

const { SSR_DEADLINE_MS, forgetMayorCountsForTests, readElectionContestForSsr, readElectionEventForSsr } = await import('./elections-catalog-ssr')

const EVENT = eventOf()
const CONTEST = contestOf()
const RESULT = resultOf()
const PAGE = pageOf([CONTEST])
const failure = () => new GraphQLRequestError('GraphQL request failed: 500')
const notFound = () =>
  new GraphQLRequestError('GraphQL errors: Election occurrence not found.', {
    graphQLErrors: [{ message: 'Election occurrence not found.', extensions: { code: 'NOT_FOUND' } }],
  })

beforeEach(() => {
  for (const mock of [fetchElectionEvent, fetchElectionContests, fetchElectionContest, fetchElectionResult, readMayoraltyEdition, loggerError]) mock.mockReset()
  forgetMayorCountsForTests()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('the server reads', () => {
  it('read under a deadline of their own, tied to the request', async () => {
    fetchElectionContest.mockResolvedValue(null)
    const request = new AbortController()
    await expect(readElectionContestForSsr('k', request.signal)).resolves.toEqual({ contest: null })
    const signal = fetchElectionContest.mock.calls[0]?.[1] as AbortSignal
    expect(fetchElectionContest).toHaveBeenCalledWith('k', expect.any(AbortSignal))
    expect(signal).not.toBe(request.signal)
    request.abort()
    expect(signal.aborted).toBe(true)
  })

  it('give up on a slow API after a second, so the first byte is not held', async () => {
    vi.useFakeTimers()
    expect(SSR_DEADLINE_MS).toBe(1_000)
    fetchElectionContest.mockImplementation(
      (_key: unknown, signal: AbortSignal) =>
        new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new GraphQLRequestError('deadline', { timedOut: true })))),
    )
    const read = readElectionContestForSsr('k', new AbortController().signal)
    await vi.advanceTimersByTimeAsync(SSR_DEADLINE_MS)
    await expect(read).resolves.toEqual({})
    // A read past its deadline was logged by the GraphQL client already.
    expect(loggerError).not.toHaveBeenCalled()
  })

  it('leave a failed read to the browser, and report it', async () => {
    fetchElectionContest.mockRejectedValue(failure())
    await expect(readElectionContestForSsr('k', new AbortController().signal)).resolves.toEqual({})
    expect(loggerError).toHaveBeenCalledTimes(1)
  })

  it('let a superseded request’s abort travel on', async () => {
    const abort = new DOMException('aborted', 'AbortError')
    fetchElectionContest.mockRejectedValue(abort)
    await expect(readElectionContestForSsr('k', new AbortController().signal)).rejects.toBe(abort)
  })
})

const election = (family: ElectionEvent['family'], year: number, days: readonly (readonly [string, Partial<ElectionOccurrence>])[]): ElectionEvent =>
  eventOf({ eventKey: `ro:${family}:${year}`, family, year, occurrences: days.map(([date, extra]) => dayOf(date, { occurrenceKey: `ro:${family}:${year}:${date}`, eventKey: `ro:${family}:${year}`, ...extra })) })
const office = (name: string, hasNationalTotals = false, contests = 1) => [{ office: name, contests, hasNationalTotals }]
const ROUNDS = election('presidential', 2019, [['2019-11-10', { offices: office('president') }], ['2019-11-24', { round: 'r2', kind: 'runoff', offices: office('president') }]])
const read = (event: ElectionEvent, search: ElectionContestsSearch = {}) => {
  fetchElectionEvent.mockResolvedValue(event)
  return readElectionEventForSsr(event.eventKey, search, new AbortController().signal)
}
const daysRead = () => fetchElectionResult.mock.calls.map(([target]) => (target as { occurrenceKey: string }).occurrenceKey.slice(-10))

describe('an event’s server read', () => {
  it('reads both rounds for the first screen, under one deadline, and no list of contests', async () => {
    fetchElectionResult.mockResolvedValue(RESULT)
    const served = await read(ROUNDS)
    expect(daysRead()).toEqual(['2019-11-10', '2019-11-24'])
    expect(served.seed?.results.map((item) => item.result)).toEqual([RESULT, RESULT])
    expect(served.seed?.results[1]?.key).toContain('2019-11-24:president:national')
    expect(fetchElectionResult.mock.calls[0]?.[1]).toBe(fetchElectionEvent.mock.calls[0]?.[1])
    expect(fetchElectionContests).not.toHaveBeenCalled()
    expect(readMayoraltyEdition).not.toHaveBeenCalled()
  })

  it('leaves a round that failed out of the seed, so the page asks for it and never shows the other in its place', async () => {
    fetchElectionResult.mockImplementation(async (target: { occurrenceKey: string }) => {
      if (target.occurrenceKey.endsWith('11-24')) throw failure()
      return RESULT
    })
    const served = await read(ROUNDS)
    expect(served.event).toBe(ROUNDS)
    expect(served.seed?.results).toHaveLength(1)
    expect(served.seed?.results[0]?.key).toContain('2019-11-10')
  })

  it('counts a local edition’s mayoralties after the event, and sends the counted lines alone', async () => {
    readMayoraltyEdition.mockResolvedValue({ places: new Map([['1', { county: 'CJ', winner: { key: 'psd', label: 'PSD', families: ['psd'] } }]]), unmatched: new Set() })
    const served = await read(election('local', 2024, [['2024-06-09', { offices: office('mayor', true, 3186) }]]))
    expect(readMayoraltyEdition).toHaveBeenCalledWith('2024', expect.any(AbortSignal))
    expect(served.seed).toEqual({ results: [], mayors: { lines: [{ key: 'psd', line: 'psd', name: 'PSD', value: 1 }], rest: 0, counted: 1, missing: 0 } })
    expect(JSON.stringify(served)).not.toContain('winner')
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })

  it('asks for the mayoralty table only once the event is read: the large read beside it held the event past the deadline', async () => {
    let answer!: (event: ElectionEvent) => void
    fetchElectionEvent.mockReturnValue(new Promise<ElectionEvent>((resolve) => (answer = resolve)))
    readMayoraltyEdition.mockResolvedValue({ places: new Map(), unmatched: new Set() })
    const reading = readElectionEventForSsr('ro:local:2024', {}, new AbortController().signal)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchElectionEvent).toHaveBeenCalledOnce()
    expect(readMayoraltyEdition).not.toHaveBeenCalled()
    answer(election('local', 2024, [['2024-06-09', { offices: office('mayor', true, 3186) }]]))
    expect((await reading).seed?.mayors).toBeDefined()
    expect(readMayoraltyEdition).toHaveBeenCalledOnce()
  })

  it('reads an edition’s mayoralties once for every page that asks: a page past its limit leaves the read running for the next', async () => {
    vi.useFakeTimers()
    let table!: (edition: unknown) => void
    let asked: AbortSignal | undefined
    readMayoraltyEdition.mockImplementation((_year: string, signal: AbortSignal) => {
      asked = signal
      return new Promise((resolve) => (table = resolve))
    })
    const local = election('local', 2024, [['2024-06-09', { offices: office('mayor', true, 3186) }]])
    const first = Promise.all([read(local), read(local)])
    await vi.advanceTimersByTimeAsync(SSR_DEADLINE_MS)
    expect(await first).toEqual([{ event: local }, { event: local }])
    expect(asked?.aborted).toBe(false)
    table({ places: new Map(), unmatched: new Set() })
    await vi.advanceTimersByTimeAsync(0)
    expect((await read(local)).seed?.mayors).toBeDefined()
    expect(readMayoraltyEdition).toHaveBeenCalledOnce()
  })

  it('keeps the event when the mayoralty table is late, and counts it beside an office the address names', async () => {
    readMayoraltyEdition.mockRejectedValue(new GraphQLRequestError('deadline', { timedOut: true }))
    const local = election('local', 2024, [['2024-06-09', { offices: [...office('mayor', true, 3186), ...office('county_council', true, 41)] }]])
    await expect(read(local)).resolves.toEqual({ event: local })
    readMayoraltyEdition.mockResolvedValue({ places: new Map(), unmatched: new Set() })
    fetchElectionResult.mockResolvedValue(RESULT)
    const served = await read(local, { total: 'county_council' })
    expect(served.seed?.mayors).toBeDefined()
    expect(served.seed?.results).toHaveLength(1)
  })

  it('reads the contests only where the address opens the list, with its filters, and none for a day the event has not', async () => {
    fetchElectionResult.mockResolvedValue(RESULT)
    fetchElectionContests.mockResolvedValue(PAGE)
    const local = election('local', 2016, [['2016-06-05', { offices: office('mayor', true, 3186) }]])
    readMayoraltyEdition.mockRejectedValue(failure())
    const search = { data: '2016-06-05', functie: 'mayor' }
    await expect(read(local, search)).resolves.toMatchObject({ contests: { occurrenceKey: 'ro:local:2016:2016-06-05', search, page: PAGE } })
    expect(fetchElectionContests).toHaveBeenCalledWith('ro:local:2016:2016-06-05', search, expect.any(AbortSignal))
    fetchElectionContests.mockClear()
    await read(local, { data: '2016-06-05' })
    await read(local, { data: '2016-01-01', functie: 'mayor' })
    expect(fetchElectionContests).not.toHaveBeenCalled()
  })

  it('opens the list for a later page an anonymous read cannot have, on its first', async () => {
    fetchElectionResult.mockResolvedValue(RESULT)
    fetchElectionContests.mockResolvedValue(PAGE)
    fetchElectionEvent.mockResolvedValue(ROUNDS)
    await expect(readElectionEventForSsr(ROUNDS.eventKey, { pagina: 2 }, new AbortController().signal, { pagina: undefined })).resolves.toMatchObject({ contests: { occurrenceKey: 'ro:presidential:2019:2019-11-10', search: { pagina: undefined } } })
  })

  it('reads a referendum’s questions, then each one’s answer, whatever filters the address has', async () => {
    const vote = election('referendum', 2019, [['2019-05-26', { offices: office('referendum:q1') }]])
    const question = contestOf({ contestKey: 'ro:referendum:2019:2019-05-26:referendum:q1:national', occurrenceKey: 'ro:referendum:2019:2019-05-26', office: 'referendum:q1' })
    fetchElectionContests.mockResolvedValue(pageOf([question]))
    fetchElectionResult.mockResolvedValue(RESULT)
    const served = await read(vote, { judet: 'CJ' })
    expect(fetchElectionContests).toHaveBeenCalledWith('ro:referendum:2019:2019-05-26', {}, expect.any(AbortSignal))
    expect(served.contests?.search).toEqual({})
    expect(served.seed?.results).toHaveLength(1)
  })

  it('reads the latest day’s contests for an election with nothing for the whole country, and keeps it when they fail', async () => {
    const partial = election('local', 2025, [['2025-05-04', { kind: 'partial', offices: office('mayor') }]])
    fetchElectionContests.mockResolvedValue(PAGE)
    await expect(read(partial)).resolves.toEqual({ event: partial, contests: { occurrenceKey: 'ro:local:2025:2025-05-04', search: {}, page: PAGE } })
    fetchElectionContests.mockRejectedValue(failure())
    await expect(read(partial)).resolves.toEqual({ event: partial })
    // A list the API does not have is no fault to report; a failure is.
    expect(loggerError).toHaveBeenCalledTimes(1)
    fetchElectionContests.mockRejectedValue(notFound())
    await expect(read(partial)).resolves.toEqual({ event: partial })
    expect(loggerError).toHaveBeenCalledTimes(1)
  })

  it('tells an event the API does not have from one that failed to read', async () => {
    fetchElectionEvent.mockResolvedValue(null)
    await expect(readElectionEventForSsr('ro:presidential:1999', {}, new AbortController().signal)).resolves.toEqual({ event: null })
    fetchElectionEvent.mockRejectedValue(failure())
    await expect(readElectionEventForSsr('ro:presidential:2019', {}, new AbortController().signal)).resolves.toEqual({})
    expect(fetchElectionResult).not.toHaveBeenCalled()
  })
})

describe('a contest’s server read', () => {
  it('reads the contest, then its figures and its event side by side', async () => {
    fetchElectionContest.mockResolvedValue(CONTEST)
    fetchElectionResult.mockResolvedValue(RESULT)
    fetchElectionEvent.mockResolvedValue(EVENT)
    await expect(readElectionContestForSsr(CONTEST.contestKey, new AbortController().signal)).resolves.toEqual({ contest: CONTEST, result: RESULT, event: EVENT })
    expect(fetchElectionResult).toHaveBeenCalledWith(CONTEST, expect.any(AbortSignal))
    expect(fetchElectionEvent).toHaveBeenCalledWith('ro:local:2024', expect.any(AbortSignal))
  })

  it('keeps a place without figures as null, apart from a failed read', async () => {
    fetchElectionContest.mockResolvedValue(CONTEST)
    fetchElectionResult.mockResolvedValue(null)
    fetchElectionEvent.mockRejectedValue(failure())
    await expect(readElectionContestForSsr(CONTEST.contestKey, new AbortController().signal)).resolves.toEqual({ contest: CONTEST, result: null })
  })

  it('answers a missing contest with null and reads nothing more', async () => {
    fetchElectionContest.mockResolvedValue(null)
    await expect(readElectionContestForSsr('missing', new AbortController().signal)).resolves.toEqual({ contest: null })
    expect(fetchElectionResult).not.toHaveBeenCalled()
    expect(fetchElectionEvent).not.toHaveBeenCalled()
  })
})
