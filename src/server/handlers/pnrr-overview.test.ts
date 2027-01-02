import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PnrrSearchState } from '@/schemas/pnrr'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import { fetchMapPopulation } from '@/lib/api/map-population'
import {
  FIXTURE_EXCHANGE_RATES,
  FIXTURE_RELEASE_ID,
  makeFixtureRelease,
  makeFixtureSnapshot,
  makeFixtureSnapshotEnvelope,
  NEXT_FIXTURE_RELEASE_ID,
} from '@/features/pnrr/lib/pnrr-api-snapshot.fixture'
import {
  buildPnrrOverviewRequestPath,
  PNRR_DASHBOARD_RELEASE_HEADER,
  type PnrrOverviewPart,
  type PnrrOverviewPartParams,
} from '@/features/pnrr/lib/pnrr-overview-request'
import {
  buildPnrrQueryResult,
  buildPnrrWorkerModelFromApiSnapshot,
  createPnrrFilteredProjectsCache,
} from '@/features/pnrr/workers/pnrr-query-model'
import type {
  PnrrServerOverview,
  PnrrWorkerMapModel,
  PnrrWorkerProjectPage,
} from '@/features/pnrr/workers/pnrr-worker-types'
import {
  PNRR_DASHBOARD_SNAPSHOT_PATH,
  resetPnrrDashboardReleaseState,
} from './pnrr-dashboard-release'
import {
  handlePnrrOverviewRequest,
  PNRR_VISITOR_CHECK_PATH,
  readPnrrOverviewForSsr,
  readReadyPnrrOverview,
  verifyPnrrVisitorWithApi,
  type PnrrVisitorCheck,
  type PnrrVisitorVerifier,
} from './pnrr-overview'

vi.mock('@/lib/api/map-population', () => ({ fetchMapPopulation: vi.fn() }))

const snapshots = new Map([
  [FIXTURE_RELEASE_ID, makeFixtureSnapshotEnvelope(FIXTURE_RELEASE_ID)],
  [NEXT_FIXTURE_RELEASE_ID, makeFixtureSnapshotEnvelope(NEXT_FIXTURE_RELEASE_ID)],
])

let activeRelease: PnrrLiveRelease
let now: number
const readRelease = vi.fn(async () => activeRelease)
const fetchSnapshot = vi.fn(async (input: RequestInfo | URL) => {
  const url = new URL(String(input))
  const snapshot = snapshots.get(url.searchParams.get('assertReleaseId') ?? '')
  return snapshot
    ? new Response(JSON.stringify(snapshot), {
        headers: { 'content-type': 'application/json' },
      })
    : new Response('{}', { status: 404 })
})

function workerResult(search: Partial<PnrrSearchState>) {
  const model = buildPnrrWorkerModelFromApiSnapshot(
    makeFixtureSnapshot(FIXTURE_RELEASE_ID),
  )
  const result = buildPnrrQueryResult(
    model,
    { search },
    createPnrrFilteredProjectsCache(),
  )
  return JSON.parse(JSON.stringify(result)) as typeof result
}

// Who the handler is told the visitor is, for a later page or the export.
let visitor: PnrrVisitorCheck
const verifyVisitor = vi.fn<PnrrVisitorVerifier>(async () => visitor)

async function request(
  search: Partial<PnrrSearchState>,
  part: PnrrOverviewPart = 'summary',
  options: {
    readonly releaseId?: string | null
    readonly params?: PnrrOverviewPartParams
  } = { releaseId: FIXTURE_RELEASE_ID },
): Promise<Response> {
  return handlePnrrOverviewRequest(
    new Request(
      `https://example.test${buildPnrrOverviewRequestPath(search, part, options)}`,
    ),
    { verifyVisitor },
  )
}

beforeEach(() => {
  visitor = 'anonymous'
  verifyVisitor.mockClear()
  now = 1_000_000
  activeRelease = makeFixtureRelease(FIXTURE_RELEASE_ID)
  readRelease.mockClear()
  fetchSnapshot.mockClear()
  vi.mocked(fetchMapPopulation).mockReset()
  vi.mocked(fetchMapPopulation).mockRejectedValue(new Error('no population in this test'))
  resetPnrrDashboardReleaseState({
    readRelease,
    fetchSnapshot: fetchSnapshot as unknown as typeof fetch,
    apiBaseUrl: () => 'https://example.test',
    now: () => now,
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw new Error('no other network read is allowed')
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the release-backed dashboard answers', () => {
  it.each([
    {},
    { counties: ['Cluj'] },
    { components: ['C12'], includeNational: false },
    { beneficiaryCui: '4267117' },
    { search: 'spital', fundingSources: ['loan'] },
  ] satisfies Partial<PnrrSearchState>[])(
    'serves the worker overview of the release for %j',
    async (search) => {
      const response = await request(search)
      const body = (await response.json()) as PnrrServerOverview
      const { mapPreview: _mapPreview, ...expectedOverview } =
        workerResult(search).overview

      expect(response.status).toBe(200)
      expect(response.headers.get(PNRR_DASHBOARD_RELEASE_HEADER)).toBe(
        FIXTURE_RELEASE_ID,
      )
      expect(response.headers.get('cache-control')).toContain('s-maxage=3600')
      expect(body.fileSetId).toBe(FIXTURE_RELEASE_ID)
      expect(body.overview).toEqual(expectedOverview)
      // Listed MIPE values rank beneficiaries; no ORDS payment is claimed.
      expect(body.overview.beneficiaryRankingSource).toBe('listed-project-value')
      expect(body.meta.paymentCapability).toBe('degraded')
      expect(body.meta.officialAllocatedTotalEur).toBe(21_410_527_592.99)
      expect(body.meta.officialReceivedTotalEur).toBe(10_100_000_000)
      expect(body.meta.officialPaidTotalEur).toBeNull()
      expect(body.meta.exchangeRates).toEqual(FIXTURE_EXCHANGE_RATES)
    },
  )

  it('serves the per-resident map from the published population, and never keeps an answer without it', async () => {
    const readMap = async (series: 'per-capita' | 'total-value') => {
      const response = await request({ granularity: 'county' }, 'map', {
        releaseId: FIXTURE_RELEASE_ID,
        params: { series },
      })
      const { mapModel } = (await response.json()) as { readonly mapModel: PnrrWorkerMapModel }
      return { cacheControl: response.headers.get('cache-control'), mapModel }
    }

    const without = await readMap('per-capita')
    expect(without.cacheControl).toBe('no-store')
    expect(without.mapModel.series.data).toEqual([])
    const total = await readMap('total-value')
    expect(total.cacheControl).toContain('s-maxage=3600')

    vi.mocked(fetchMapPopulation).mockImplementation(async (year) => [
      {
        territoryCode: 'CJ',
        territoryId: 1,
        year,
        population: 1_000,
        metadata: {
          sourceYearMin: year,
          sourceYearMax: year,
          maxCarryAge: 0,
          carriedCount: 0,
          provisionalCount: 0,
          sourceUrl: null,
        },
      },
    ])
    // A new process, or the next try after the pause.
    resetPnrrDashboardReleaseState({
      readRelease,
      fetchSnapshot: fetchSnapshot as unknown as typeof fetch,
      apiBaseUrl: () => 'https://example.test',
      now: () => now,
    })
    const served = await readMap('per-capita')
    expect(served.cacheControl).toContain('s-maxage=3600')
    expect(served.mapModel.populationYears).toEqual({ year: 2026, sectorsYear: null })
    const cluj = total.mapModel.series.data.find((point) => point.county_code === 'CJ')
    expect(served.mapModel.series.data).toMatchObject([{ county_code: 'CJ', amount: (cluj?.amount ?? 0) / 1_000 }])
  })

  it('serves the explorer parts as the worker would', async () => {
    const search: Partial<PnrrSearchState> = { sortBy: 'title', sortOrder: 'asc' }
    const worker = workerResult(search)

    const projects = await request(search, 'projects')
    expect((await projects.json()) as PnrrWorkerProjectPage).toEqual(
      worker.projectPage,
    )
    expect(await (await request(search, 'beneficiaries')).json()).toEqual(
      worker.beneficiaryPage,
    )
    expect(await (await request(search, 'anomalies')).json()).toEqual(
      worker.comparisonModel,
    )
    expect(await (await request(search, 'facets')).json()).toEqual(
      worker.filterFacets,
    )
    expect(await (await request(search, 'map')).json()).toEqual({
      mapModel: worker.mapModel,
    })

    const detail = await request({}, 'project', {
      releaseId: FIXTURE_RELEASE_ID,
      params: { projectId: 'key:project-1' },
    })
    expect(await detail.json()).toMatchObject({
      project: { id: 'key:project-1', recordCount: 2 },
    })

    const beneficiary = await request({}, 'beneficiary', {
      releaseId: FIXTURE_RELEASE_ID,
      params: { detailCui: '4267117' },
    })
    expect(await beneficiary.json()).toMatchObject({
      beneficiary: { cui: '4267117', count: 1 },
    })
  })

  it('exports the filtered projects as CSV, named and sourced by the release', async () => {
    visitor = 'signed-in'
    const response = await request({ counties: ['Cluj'] }, 'csv')
    const csv = await response.text()

    expect(response.headers.get('content-type')).toContain('text/csv')
    expect(response.headers.get('content-disposition')).toContain(
      'pnrr-projects-pnrr-release-v1_mipe-20261015T000000Z.csv',
    )
    expect(csv.split('\r\n')).toHaveLength(3)
    expect(csv).toContain(FIXTURE_RELEASE_ID)
    expect(csv).not.toContain('20260619')
  })

  it('reads one snapshot per release, from the API, however many requests arrive at once', async () => {
    await Promise.all([
      request({}),
      request({}, 'projects'),
      request({ counties: ['Cluj'] }, 'map'),
    ])
    await request({}, 'beneficiaries')

    expect(fetchSnapshot).toHaveBeenCalledTimes(1)
    const snapshotUrl = new URL(String(fetchSnapshot.mock.calls[0]![0]))
    expect(snapshotUrl.pathname).toBe(PNRR_DASHBOARD_SNAPSHOT_PATH)
    expect(snapshotUrl.searchParams.get('assertReleaseId')).toBe(
      FIXTURE_RELEASE_ID,
    )
    // Nothing else was fetched: no raw file, no S3 object.
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('follows a declared release switch and refuses the old release', async () => {
    await request({})
    activeRelease = makeFixtureRelease(NEXT_FIXTURE_RELEASE_ID)

    // A browser that already read the new release declares it: the server
    // re-reads the active release at once instead of waiting out its cache.
    const next = await request({}, 'summary', {
      releaseId: NEXT_FIXTURE_RELEASE_ID,
    })
    expect(next.status).toBe(200)
    expect(next.headers.get(PNRR_DASHBOARD_RELEASE_HEADER)).toBe(
      NEXT_FIXTURE_RELEASE_ID,
    )
    expect(((await next.json()) as PnrrServerOverview).fileSetId).toBe(
      NEXT_FIXTURE_RELEASE_ID,
    )

    // A page still on the old release is told to re-read it, not served it.
    const stale = await request({}, 'projects', {
      releaseId: FIXTURE_RELEASE_ID,
    })
    expect(stale.status).toBe(409)
    expect(stale.headers.get('cache-control')).toBe('no-store')
    expect(await stale.json()).toEqual({
      error: 'release_mismatch',
      releaseId: NEXT_FIXTURE_RELEASE_ID,
    })
    expect(fetchSnapshot).toHaveBeenCalledTimes(2)
  })

  it('never serves a snapshot of another release under the asked one', async () => {
    fetchSnapshot.mockResolvedValueOnce(
      new Response(
        JSON.stringify(makeFixtureSnapshotEnvelope(NEXT_FIXTURE_RELEASE_ID)),
      ),
    )

    const response = await request({})

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'release_changing' })
  })

  it('reads nothing for an abstained release', async () => {
    activeRelease = makeFixtureRelease(FIXTURE_RELEASE_ID, { state: 'abstained' })

    const response = await request({})

    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: 'release_abstained' })
    expect(fetchSnapshot).not.toHaveBeenCalled()
  })

  it('answers 502, uncached, when the snapshot cannot be read, and waits before trying again', async () => {
    fetchSnapshot.mockResolvedValueOnce(new Response('{}', { status: 500 }))

    const failed = await request({})
    const retried = await request({})

    expect(failed.status).toBe(502)
    expect(failed.headers.get('cache-control')).toBe('no-store')
    expect(retried.status).toBe(502)
    expect(fetchSnapshot).toHaveBeenCalledTimes(1)

    now += 31_000
    expect((await request({})).status).toBe(200)
    expect(fetchSnapshot).toHaveBeenCalledTimes(2)
  })

  it('answers the bare address, which names no release and no version', async () => {
    const response = await handlePnrrOverviewRequest(new Request('https://example.test/api/pnrr/overview'), { verifyVisitor })

    expect(response.status).toBe(200)
  })

  it('gives the page before nothing to read as its own: the header it looks for is gone', async () => {
    const response = await request({})

    expect(response.status).toBe(200)
    expect(response.headers.get('x-pnrr-release-id')).toBeNull()
    expect(response.headers.get(PNRR_DASHBOARD_RELEASE_HEADER)).toBe(FIXTURE_RELEASE_ID)
  })

  it('refuses invalid or oversized input before any read', async () => {
    const send = (query: string) =>
      handlePnrrOverviewRequest(
        new Request(`https://example.test/api/pnrr/overview?${query}`),
      )

    expect(
      (await send(`fundingSources=${encodeURIComponent('["gift"]')}`)).status,
    ).toBe(400)
    expect((await send('entityTypes=bogus')).status).toBe(400)
    expect((await send(`entityTypes=${encodeURIComponent('["private","bogus"]')}`)).status).toBe(400)
    expect((await send(`comparisons=${encodeURIComponent('["over-100-paid","bogus"]')}`)).status).toBe(400)
    expect((await send('part=raw')).status).toBe(400)
    expect((await send('release=..%2Fetc')).status).toBe(400)
    expect((await send(`part=project&projectId=${'x'.repeat(600)}`)).status).toBe(
      400,
    )
    expect((await send('part=project')).status).toBe(400)
    expect((await send('part=map&series=everything')).status).toBe(400)
    expect((await send(`search=${'a'.repeat(5000)}`)).status).toBe(414)
    expect(readRelease).not.toHaveBeenCalled()
    expect(fetchSnapshot).not.toHaveBeenCalled()
  })
})

describe('the paging rule: later pages and the full CSV need a signed-in visitor', () => {
  const send = (query: string) =>
    handlePnrrOverviewRequest(
      new Request(
        `https://example.test/api/pnrr/overview?release=${FIXTURE_RELEASE_ID}&${query}`,
      ),
      { verifyVisitor },
    )

  it.each([
    ['projects page 2', 'part=projects&page=2'],
    ['anomalies page 3', 'part=anomalies&page=3'],
    ['beneficiaries page 2', 'part=beneficiaries&beneficiaryPage=2'],
    ['the full CSV', 'part=csv'],
    ['a page written as a decimal', 'part=projects&page=2.0'],
    ['a fractional page past the first', 'part=beneficiaries&beneficiaryPage=2.7'],
  ])('refuses %s to an anonymous visitor, uncached, before any read', async (_name, query) => {
    const response = await send(query)

    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ code: 'AUTH_REQUIRED' })
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect(verifyVisitor).toHaveBeenCalledTimes(1)
    expect(fetchSnapshot).not.toHaveBeenCalled()
  })

  it('keeps the first pages, the summary, the maps, the options and the details open without asking', async () => {
    for (const query of [
      'part=projects',
      'part=projects&page=1&pageSize=100',
      'part=anomalies',
      'part=beneficiaries&beneficiaryPage=1',
      'part=summary',
      'part=map-preview',
      'part=map',
      'part=facets',
      'part=project&projectId=key%3Aproject-1',
      'part=beneficiary&detailCui=4267117',
    ]) {
      const response = await send(query)
      expect(response.status, query).toBe(200)
      expect(response.headers.get('cache-control'), query).toContain('public')
    }
    expect(verifyVisitor).not.toHaveBeenCalled()
  })

  it('reads a page it cannot parse as the first page, and serves that one', async () => {
    const response = await send(`part=projects&page=${encodeURIComponent('"2"')}`)

    expect(response.status).toBe(200)
    expect(((await response.json()) as PnrrWorkerProjectPage).page).toBe(1)
    expect(verifyVisitor).not.toHaveBeenCalled()
  })

  it('serves a verified visitor the later page and the CSV, never for a shared cache', async () => {
    visitor = 'signed-in'

    for (const query of ['part=projects&page=2', 'part=beneficiaries&beneficiaryPage=2', 'part=anomalies&page=2', 'part=csv']) {
      const response = await send(query)
      expect(response.status, query).toBe(200)
      expect(response.headers.get('cache-control'), query).toBe('private, no-store')
      expect(response.headers.get('vary'), query).toContain('Authorization')
    }
  })

  it('serves a verified visitor the page asked for, not the first one', async () => {
    visitor = 'signed-in'

    const response = await send('part=projects&page=2&pageSize=1')

    expect(response.status).toBe(200)
    expect(((await response.json()) as PnrrWorkerProjectPage).page).toBe(2)
  })

  it('answers 503, not a refusal, when the visitor cannot be checked', async () => {
    visitor = 'unavailable'

    const response = await send('part=projects&page=2')

    expect(response.status).toBe(503)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ error: 'visitor_check_unavailable' })
    expect(fetchSnapshot).not.toHaveBeenCalled()
  })
})

describe('verifyPnrrVisitorWithApi', () => {
  const API = 'https://api.example.test'
  const withToken = (value: string | null) =>
    new Request('https://app.example.test/api/pnrr/overview?part=csv', {
      headers: value === null ? {} : { authorization: value },
    })

  it('asks nothing for a request without session credentials', async () => {
    const fetchImpl = vi.fn<typeof fetch>()

    expect(await verifyPnrrVisitorWithApi(withToken(null), { apiBaseUrl: () => API, fetchImpl })).toBe('anonymous')
    expect(await verifyPnrrVisitorWithApi(withToken('Basic abc'), { apiBaseUrl: () => API, fetchImpl })).toBe('anonymous')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('asks the API’s session check, which answers 204 for a valid bearer', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))

    expect(PNRR_VISITOR_CHECK_PATH).toBe('/api/v1/auth/session')
    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok-1'), { apiBaseUrl: () => API, fetchImpl })).toBe('signed-in')
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${API}/api/v1/auth/session`)
  })

  it('keeps a cookie-only request anonymous without contacting the API', async () => {
    const input = new Request('https://app.example.test/api/pnrr/overview', {
      headers: { cookie: '__session=test.jwt.signature' },
    })
    const fetchImpl = vi.fn<typeof fetch>()
    expect(await verifyPnrrVisitorWithApi(input, { apiBaseUrl: () => API, fetchImpl })).toBe('anonymous')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('sends the token to the configured API only, with no redirect followed', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))

    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok-1'), { apiBaseUrl: () => `${API}/`, fetchImpl })).toBe('signed-in')
    const [target, init] = fetchImpl.mock.calls[0]!
    expect(String(target)).toBe(`${API}${PNRR_VISITOR_CHECK_PATH}`)
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer tok-1')
    expect(init?.redirect).toBe('error')
    expect(init?.signal).toBeInstanceOf(AbortSignal)
  })

  it.each([
    [200, 'unavailable'],
    [201, 'unavailable'],
    [401, 'anonymous'],
    [403, 'anonymous'],
    [404, 'unavailable'],
    [500, 'unavailable'],
    [503, 'unavailable'],
  ] as const)('reads an API answer %i as %s', async (status, expected) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(status === 401 ? '{"ok":false,"error":"AUTH_REQUIRED"}' : '{}', { status }))

    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: () => API, fetchImpl })).toBe(expected)
  })

  it('asks on the base’s own path, never after a query or fragment the base carries', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }))
    await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: () => `${API}/edge/?x=1#f`, fetchImpl })
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${API}/edge/api/v1/auth/session`)
  })

  it('reads a malformed API address as a check that cannot be made, not a crash', async () => {
    const fetchImpl = vi.fn<typeof fetch>()
    const throwing = () => {
      throw new Error('INTERNAL_API_URL is not a URL')
    }
    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: throwing, fetchImpl })).toBe('unavailable')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('cannot say when the API is unreachable or not configured as an http(s) origin', async () => {
    const failing = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed')
    })
    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: () => API, fetchImpl: failing })).toBe('unavailable')

    const unused = vi.fn<typeof fetch>()
    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: () => '', fetchImpl: unused })).toBe('unavailable')
    expect(await verifyPnrrVisitorWithApi(withToken('Bearer tok'), { apiBaseUrl: () => 'file:///etc', fetchImpl: unused })).toBe('unavailable')
    expect(unused).not.toHaveBeenCalled()
  })
})

describe('readPnrrOverviewForSsr', () => {
  it('renders the same overview as the API once the release model is in memory', async () => {
    const search: Partial<PnrrSearchState> = { counties: ['Cluj'] }
    const body = await (await request(search)).json()

    expect(
      JSON.parse(
        JSON.stringify(readPnrrOverviewForSsr(search, FIXTURE_RELEASE_ID)),
      ),
    ).toEqual(body)
  })

  it('renders nothing, and starts the snapshot load, when the model is not in memory', async () => {
    expect(readPnrrOverviewForSsr({}, FIXTURE_RELEASE_ID)).toBeNull()

    await vi.waitFor(() => expect(fetchSnapshot).toHaveBeenCalledTimes(1))
    await vi.waitFor(() =>
      expect(readPnrrOverviewForSsr({}, FIXTURE_RELEASE_ID)).not.toBeNull(),
    )
  })

  it('has the figures of a release the API changed to half a minute ago, for its first visitor', async () => {
    vi.useFakeTimers()
    try {
      readPnrrOverviewForSsr({}, FIXTURE_RELEASE_ID)
      await vi.waitFor(() => expect(readPnrrOverviewForSsr({}, FIXTURE_RELEASE_ID)).not.toBeNull())

      activeRelease = makeFixtureRelease(NEXT_FIXTURE_RELEASE_ID)
      await vi.advanceTimersByTimeAsync(30_000)
      expect(readPnrrOverviewForSsr({}, NEXT_FIXTURE_RELEASE_ID)?.fileSetId).toBe(NEXT_FIXTURE_RELEASE_ID)
    } finally {
      resetPnrrDashboardReleaseState()
      vi.useRealTimers()
    }
  })
})

describe('readReadyPnrrOverview (the share image)', () => {
  it('answers only the default overview already built in memory: it never loads a model or builds an overview (final review, #3)', async () => {
    expect(readReadyPnrrOverview(FIXTURE_RELEASE_ID)).toBeNull()
    expect(fetchSnapshot).not.toHaveBeenCalled()

    // A page render loads the model, and the model's load builds the default overview: the image reads that copy.
    const body = await (await request({})).json()
    expect(JSON.parse(JSON.stringify(readReadyPnrrOverview(FIXTURE_RELEASE_ID)))).toEqual(body)

    // Readers' filtered overviews push each other out, never the default one: without it the card would be refused until
    // someone asked this server for the unfiltered page.
    for (let index = 0; index < 40; index += 1) await request({ search: `filtru ${index}` })
    expect(JSON.parse(JSON.stringify(readReadyPnrrOverview(FIXTURE_RELEASE_ID)))).toEqual(body)
  })
})
