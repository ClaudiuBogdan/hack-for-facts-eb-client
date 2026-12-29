import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient } from '@tanstack/react-query'

const fetchers = vi.hoisted(() => ({
  fetchParliamentHub: vi.fn(),
  fetchParliamentFreshness: vi.fn(),
  fetchParliamentAgendas: vi.fn(),
  fetchParliamentVotes: vi.fn(),
  fetchParliamentBills: vi.fn(),
  fetchParliamentVoteActivity: vi.fn(),
  fetchParliamentBillActivity: vi.fn(),
}))

const pointsApi = vi.hoisted(() => ({ fetchAgendaPoints: vi.fn() }))
const billsApi = vi.hoisted(() => ({ fetchParliamentBillStatusCounts: vi.fn() }))
const lawsApi = vi.hoisted(() => ({ fetchParliamentPromulgatedLaws: vi.fn() }))

vi.mock('./parliament-api', () => fetchers)
vi.mock('./parliament-promulgated-laws-api', () => lawsApi)
vi.mock('./parliament-agenda-points-api', async () => ({
  ...(await vi.importActual<typeof import('./parliament-agenda-points-api')>('./parliament-agenda-points-api')),
  fetchAgendaPoints: pointsApi.fetchAgendaPoints,
}))
vi.mock('./parliament-bills-list-api', async () => ({
  ...(await vi.importActual<typeof import('./parliament-bills-list-api')>('./parliament-bills-list-api')),
  fetchParliamentBillStatusCounts: billsApi.fetchParliamentBillStatusCounts,
}))

/** The figures' first day, as the route's loader hands it over. */
const WINDOW_START = '2025-12-10'
const COUNTS = { total: 1252, in_progress: 954, promulgated: 236, rejected: 40, withdrawn: 10, lapsed: 12, unknown: 0 }
const LAWS = { laws: 237, withoutDate: 6 }
const POINTS = { agendaKey: 'cdep:2026:1', itemCount: 12, points: [], debateCount: 8, urgentCount: 0, reservedCount: 0 }

function answerAll() {
  fetchers.fetchParliamentHub.mockResolvedValue({ hub: true })
  fetchers.fetchParliamentFreshness.mockResolvedValue({ lastLoadedAt: '2026-07-28T05:00:00+03:00' })
  fetchers.fetchParliamentAgendas.mockResolvedValue({ agendas: [{ agendaKey: 'cdep:2026:1' }] })
  fetchers.fetchParliamentVotes.mockImplementation((search: { chamber?: string; from?: string; pageSize?: number }) =>
    Promise.resolve({ votes: [], chamber: search.chamber ?? 'all', from: search.from, pageSize: search.pageSize }),
  )
  billsApi.fetchParliamentBillStatusCounts.mockResolvedValue(COUNTS)
  lawsApi.fetchParliamentPromulgatedLaws.mockResolvedValue(LAWS)
  pointsApi.fetchAgendaPoints.mockResolvedValue(POINTS)
  fetchers.fetchParliamentBills.mockResolvedValue({ bills: [] })
  fetchers.fetchParliamentVoteActivity.mockImplementation((year: number) => Promise.resolve({ year }))
  fetchers.fetchParliamentBillActivity.mockImplementation((year: number) => Promise.resolve({ year }))
}

beforeEach(() => {
  vi.resetModules()
  for (const fetcher of [...Object.values(fetchers), pointsApi.fetchAgendaPoints, billsApi.fetchParliamentBillStatusCounts, lawsApi.fetchParliamentPromulgatedLaws]) fetcher.mockReset()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('seedParliamentHubForSsr', () => {
  it('puts every hub read in the cache under the key its hook asks for', async () => {
    answerAll()
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')
    const client = new QueryClient()

    const seed = await seedParliamentHubForSsr(client, WINDOW_START)

    expect(seed).toEqual({ complete: true })
    expect(client.getQueryData(queries.parliamentHubQuery().queryKey)).toEqual({ hub: true })
    expect(client.getQueryData(queries.parliamentAgendasQuery(1).queryKey)).toEqual({ agendas: [{ agendaKey: 'cdep:2026:1' }] })
    expect(
      client.getQueryData(queries.parliamentVotesQuery(queries.hubChamberVotesSearch('senat')).queryKey),
    ).toMatchObject({ votes: [], chamber: 'senat', pageSize: 4 })
    expect(client.getQueryData(queries.parliamentBillsQuery(queries.HUB_BILLS_SEARCH).queryKey)).toEqual({ bills: [] })
    // Variant b (10 Dec 2026): the figures of the loader's window, the votes band and the newest agenda's points.
    expect(client.getQueryData(queries.parliamentVotesQuery(queries.hubVotesCountSearch(WINDOW_START)).queryKey)).toEqual({
      votes: [],
      chamber: 'all',
      from: WINDOW_START,
      pageSize: 1,
    })
    expect(client.getQueryData(queries.hubBillStatusCountsQuery(WINDOW_START).queryKey)).toEqual(COUNTS)
    expect(billsApi.fetchParliamentBillStatusCounts).toHaveBeenCalledWith({ from: WINDOW_START })
    expect(client.getQueryData(queries.hubPromulgatedLawsQuery(WINDOW_START).queryKey)).toEqual(LAWS)
    expect(lawsApi.fetchParliamentPromulgatedLaws).toHaveBeenCalledWith({ from: '2025-12-10', to: '2026-12-10' })
    expect(client.getQueryData(queries.parliamentVotesQuery(queries.HUB_VOTES_BAND_SEARCH).queryKey)).toMatchObject({ pageSize: 8 })
    expect(client.getQueryData(queries.parliamentAgendaPointsQuery('cdep:2026:1').queryKey)).toEqual(POINTS)
    expect(pointsApi.fetchAgendaPoints).toHaveBeenCalledWith('cdep:2026:1')
    // The heatmaps left the main page with the old hub sections (9 Dec 2026): nothing reads them here.
    expect(fetchers.fetchParliamentVoteActivity).not.toHaveBeenCalled()
    expect(fetchers.fetchParliamentBillActivity).not.toHaveBeenCalled()
  })

  it('leaves a failed read out, keeps the rest, and says the render is incomplete', async () => {
    answerAll()
    fetchers.fetchParliamentBills.mockRejectedValue(new Error('down'))
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')
    const client = new QueryClient()

    const seed = await seedParliamentHubForSsr(client, WINDOW_START)

    expect(seed).toEqual({ complete: false })
    // Not an error state the page would render: no entry, so the browser reads it.
    expect(client.getQueryCache().find({ queryKey: queries.parliamentBillsQuery(queries.HUB_BILLS_SEARCH).queryKey })).toBeUndefined()
    expect(client.getQueryData(queries.parliamentHubQuery().queryKey)).toEqual({ hub: true })
  })

  it('stops waiting at the deadline, never sets a late answer, and asks again next time', async () => {
    vi.useFakeTimers()
    answerAll()
    let answerHub: (value: unknown) => void = () => undefined
    fetchers.fetchParliamentHub.mockReturnValueOnce(new Promise((resolve) => (answerHub = resolve)))
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')
    const client = new QueryClient()

    const pending = seedParliamentHubForSsr(client, WINDOW_START)
    await vi.advanceTimersByTimeAsync(5_000)
    const seed = await pending
    answerHub({ hub: 'late' })
    await vi.advanceTimersByTimeAsync(0)

    expect(seed).toEqual({ complete: false })
    expect(client.getQueryData(queries.parliamentHubQuery().queryKey)).toBeUndefined()
    expect(client.getQueryData(queries.parliamentFreshnessQuery().queryKey)).toEqual({
      lastLoadedAt: '2026-07-28T05:00:00+03:00',
    })

    // The stalled flight was dropped from the shared memo: the next render reads again.
    const next = new QueryClient()
    expect(await seedParliamentHubForSsr(next, WINDOW_START)).toEqual({ complete: true })
    expect(fetchers.fetchParliamentHub).toHaveBeenCalledTimes(2)
    expect(next.getQueryData(queries.parliamentHubQuery().queryKey)).toEqual({ hub: true })
  })

  it('keeps a read for the next render instead of asking the API again', async () => {
    answerAll()
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')

    await seedParliamentHubForSsr(new QueryClient(), WINDOW_START)
    await seedParliamentHubForSsr(new QueryClient(), WINDOW_START)

    expect(fetchers.fetchParliamentHub).toHaveBeenCalledTimes(1)
    expect(fetchers.fetchParliamentBills).toHaveBeenCalledTimes(1)
  })

  it('reads the newest agenda’s points only once the agendas answer, and none when no agenda is served', async () => {
    answerAll()
    fetchers.fetchParliamentAgendas.mockResolvedValue({ agendas: [] })
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')

    expect(await seedParliamentHubForSsr(new QueryClient(), WINDOW_START)).toEqual({ complete: true })
    expect(pointsApi.fetchAgendaPoints).not.toHaveBeenCalled()
  })

  it('counts a failed points read as a failed read, and keeps the agendas', async () => {
    answerAll()
    pointsApi.fetchAgendaPoints.mockRejectedValue(new Error('down'))
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')
    const client = new QueryClient()

    expect(await seedParliamentHubForSsr(client, WINDOW_START)).toEqual({ complete: false })
    expect(client.getQueryCache().find({ queryKey: queries.parliamentAgendaPointsQuery('cdep:2026:1').queryKey })).toBeUndefined()
    expect(client.getQueryData(queries.parliamentAgendasQuery(1).queryKey)).toEqual({ agendas: [{ agendaKey: 'cdep:2026:1' }] })
  })

  it('gives the points only the time the deadline leaves, so the loader never waits past it', async () => {
    vi.useFakeTimers()
    answerAll()
    fetchers.fetchParliamentAgendas.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve({ agendas: [{ agendaKey: 'cdep:2026:1' }] }), 4_000)),
    )
    pointsApi.fetchAgendaPoints.mockReturnValue(new Promise(() => undefined))
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')

    let settled = false
    const pending = seedParliamentHubForSsr(new QueryClient(), WINDOW_START).then((seed) => {
      settled = true
      return seed
    })
    await vi.advanceTimersByTimeAsync(4_999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(await pending).toEqual({ complete: false })
  })

  it('keeps a points read that answers after this render stopped waiting, for the next render', async () => {
    vi.useFakeTimers()
    answerAll()
    fetchers.fetchParliamentAgendas.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve({ agendas: [{ agendaKey: 'cdep:2026:1' }] }), 4_000)),
    )
    pointsApi.fetchAgendaPoints.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(POINTS), 2_000)))
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')

    const first = seedParliamentHubForSsr(new QueryClient(), WINDOW_START)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(await first).toEqual({ complete: false })

    // The read itself had the whole deadline: it answers at 6 s, and the next render takes it from the memo.
    await vi.advanceTimersByTimeAsync(1_000)
    const next = new QueryClient()
    expect(await seedParliamentHubForSsr(next, WINDOW_START)).toEqual({ complete: true })
    expect(pointsApi.fetchAgendaPoints).toHaveBeenCalledTimes(1)
    expect(next.getQueryData(queries.parliamentAgendaPointsQuery('cdep:2026:1').queryKey)).toEqual(POINTS)
  })

  it('asks for the window the loader gave, never one of its own', async () => {
    answerAll()
    const { seedParliamentHubForSsr } = await import('./parliament-hub-ssr')

    await seedParliamentHubForSsr(new QueryClient(), '2024-02-29')

    expect(billsApi.fetchParliamentBillStatusCounts).toHaveBeenCalledWith({ from: '2024-02-29' })
    expect(fetchers.fetchParliamentVotes).toHaveBeenCalledWith({ from: '2024-02-29', pageSize: 1 })
  })
})

describe('prefetchParliamentHub', () => {
  it('starts the same reads in the browser, then the newest agenda’s points', async () => {
    answerAll()
    const { prefetchParliamentHub } = await import('./parliament-hub-ssr')
    const queries = await import('../hooks/parliament-hub-queries')
    const client = new QueryClient()

    prefetchParliamentHub(client, WINDOW_START)
    await vi.waitFor(() => expect(client.getQueryData(queries.parliamentAgendaPointsQuery('cdep:2026:1').queryKey)).toEqual(POINTS))
    expect(client.getQueryData(queries.hubBillStatusCountsQuery(WINDOW_START).queryKey)).toEqual(COUNTS)
  })
})
