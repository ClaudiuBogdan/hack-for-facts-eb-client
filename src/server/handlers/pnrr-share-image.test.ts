import { ShareWorkerPool } from '../share-images/pool'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { pnrrOverviewSchema, type PnrrLiveRelease } from '@/schemas/pnrr-live'
import {
  buildPnrrShareImageResponseHeaders,
  handlePnrrShareImageRequest,
  readPnrrShareImageFacts,
  type PnrrShareImageFacts,
} from './pnrr-share-image'

vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graphql/graphql-client')>()),
  graphqlQuery: vi.fn(),
}))

// The share card must never reach the frozen file set or its proxy.
vi.mock('./pnrr-data-proxy', () => {
  throw new Error('The PNRR share image must not load the legacy data proxy')
})
vi.mock('@/features/pnrr/seo/pnrr-seo-snapshot', () => {
  throw new Error('The PNRR share image must not build a raw-file snapshot')
})

const RELEASE_ID = 'pnrr-release-v1:mipe-20261015T000000Z'

function makeRelease(
  releaseId = RELEASE_ID,
  state: PnrrLiveRelease['state'] = 'degraded',
): PnrrLiveRelease {
  return {
    releaseId,
    releaseKind: 'mipe_scoped',
    state,
    sourceSnapshotAt: '2026-10-15T00:00:00Z',
    completedAt: '2026-11-14T11:00:00Z',
    limitation: 'ORDS payment facts are withheld in this release.',
    lanes: [
      { lane: 'mipe_projects', state: 'served', asOf: '2026-10-15T00:00:00Z', suspended: false, reasonCodes: [] },
      { lane: 'mipe_indicators', state: 'served', asOf: '2026-10-01T00:00:00Z', suspended: false, reasonCodes: [] },
      {
        lane: 'ords_payments_capture',
        state: 'abstained',
        asOf: '2026-11-13 06:17:28+00',
        suspended: false,
        reasonCodes: ['payment_policy_pending'],
      },
    ],
  }
}

const money = (amount: string | null, currency: 'RON' | 'EUR') => ({
  factType: 'fixture',
  amount,
  currency,
  aggregationState: amount === null ? 'withheld' : 'additive',
  coveredCount: 0,
  totalCount: 0,
})

function makeOverview(releaseId = RELEASE_ID) {
  return pnrrOverviewSchema.parse({
    meta: { state: 'degraded', reasonCodes: [], caveats: [], provenance: [], coverage: [], release: makeRelease(releaseId) },
    program: {
      snapshotDate: '2026-10-15',
      projectCount: 21710,
      allocationEur: money('21410527592.99', 'EUR'),
      receivedEur: money('10100000000.00', 'EUR'),
      paidEur: money(null, 'EUR'),
    },
    beneficiaryPayments: {
      count: null,
      firstDate: null,
      lastDate: null,
      netRon: money(null, 'RON'),
      grossRon: money(null, 'RON'),
      reversalRon: money(null, 'RON'),
    },
    commitments: { count: null, additiveCount: null, unresolvedCount: null, additiveRon: money(null, 'RON') },
    delivery: {
      observedCount: 24891,
      completedCount: 3000,
      overHundredCount: 12,
      missingFinancialProgressCount: 40,
      missingPhysicalProgressCount: 41,
    },
  })
}

const makeFacts = (releaseId = RELEASE_ID, projectCount?: number): PnrrShareImageFacts => {
  const overview = makeOverview(releaseId)
  // The image's model carries no release id: releases with the same visible figures share one rendering (the engine
  // keys it by the model). A test that needs its own rendering gives its facts their own project count.
  return { release: makeRelease(releaseId), overview: projectCount === undefined ? overview : { ...overview, program: { ...overview.program, projectCount } } }
}

// The image's model (pnrrShareModel) is tested in src/server/share-images/templates/pnrr.test.tsx.

function answerGraphql({
  release = () => ({ pnrrCurrentRelease: makeRelease() }),
  overview = () => ({ pnrrOverview: makeOverview() }),
}: {
  readonly release?: () => unknown
  readonly overview?: () => unknown
} = {}) {
  vi.mocked(graphqlQuery).mockImplementation((async (
    _query: string,
    variables?: Record<string, unknown>,
    options?: { readonly operationName?: string },
  ) => {
    switch (options?.operationName) {
      case 'PnrrRelease':
        return release()
      case 'PnrrCapabilities':
        return {
          pnrrCapabilities: [
            {
              id: 'payments',
              releaseId: (variables as { assertReleaseId: string }).assertReleaseId,
              state: 'abstained',
              reasonCodes: ['payment_policy_pending'],
              limitation: null,
            },
          ],
        }
      case 'PnrrOverview':
        return overview()
      default:
        throw new Error(`Unexpected PNRR read ${options?.operationName}`)
    }
  }) as typeof graphqlQuery)
}

const operations = () =>
  vi.mocked(graphqlQuery).mock.calls.map(([, , options]) => options?.operationName)

describe('readPnrrShareImageFacts', () => {
  const fetchSpy = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads only the active release and its overview: no project page, no raw file', async () => {
    answerGraphql()

    const facts = await readPnrrShareImageFacts()

    expect(facts?.release.releaseId).toBe(RELEASE_ID)
    expect(facts?.overview.program.projectCount).toBe(21710)
    expect(operations()).toEqual(['PnrrRelease', 'PnrrCapabilities', 'PnrrOverview'])
    expect(
      vi.mocked(graphqlQuery).mock.calls.find(([, , options]) => options?.operationName === 'PnrrOverview')?.[1],
    ).toEqual({ assertReleaseId: RELEASE_ID })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('reads no facts under an abstained release', async () => {
    answerGraphql({ release: () => ({ pnrrCurrentRelease: makeRelease(RELEASE_ID, 'abstained') }) })

    expect(await readPnrrShareImageFacts()).toBeNull()
    expect(operations()).not.toContain('PnrrOverview')
  })

  it('refuses an overview from a divergent snapshot', async () => {
    answerGraphql({ overview: () => ({ pnrrOverview: makeOverview('pnrr-release-v1:other') }) })

    expect(await readPnrrShareImageFacts()).toBeNull()
  })

  it('gives up at its deadline instead of holding the request open', async () => {
    vi.mocked(graphqlQuery).mockImplementation(((
      _query: string,
      _variables?: Record<string, unknown>,
      options?: { readonly signal?: AbortSignal },
    ) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(options.signal?.reason))
      })) as typeof graphqlQuery)

    expect(await readPnrrShareImageFacts(10)).toBeNull()
  })
})

describe('handlePnrrShareImageRequest', () => {
  afterEach(() => vi.restoreAllMocks())
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47])

  it('reuses the rendering for the active release', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)
    const facts = makeFacts('pnrr-release-v1:render-once')
    const readFacts = vi.fn().mockResolvedValue(facts)

    const first = await handlePnrrShareImageRequest(
      new Request(`https://transparenta.eu/pnrr/share-image.png?release=${encodeURIComponent(facts.release.releaseId)}`),
      { readFacts },
    )
    const second = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png?components=%5B%22C7%22%5D'),
      { readFacts },
    )

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(first.headers.get('cache-control')).toContain('max-age=3600')
    expect(render).toHaveBeenCalledTimes(1)
    expect(render.mock.calls[0]?.[0].data).toMatchObject({ title: 'Planul Național de Redresare și Reziliență' })
  })

  it('does not put the new release under an older share URL', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)
    const facts = makeFacts('pnrr-release-v1:current')
    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png?release=older'),
      { readFacts: async () => facts },
    )

    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(render).not.toHaveBeenCalled()
  })

  it('serves an uncached card without figures when no release could be read', async () => {
    const render = vi.spyOn(ShareWorkerPool.prototype, 'run').mockResolvedValue(png)

    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png'),
      { readFacts: async () => null },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(render).not.toHaveBeenCalled()
  })

  it('serves the static image, uncached, when rendering fails', async () => {
    vi.spyOn(ShareWorkerPool.prototype, 'run').mockRejectedValue(new Error('no fonts'))
    const response = await handlePnrrShareImageRequest(
      new Request('https://transparenta.eu/pnrr/share-image.png'),
      {
        readFacts: async () => makeFacts('pnrr-release-v1:render-fails', 11111),
      },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('buildPnrrShareImageResponseHeaders', () => {
  it('builds cacheable and fallback response headers', () => {
    expect(buildPnrrShareImageResponseHeaders({ cacheable: true })).toMatchObject({
      'content-type': 'image/png',
      'cdn-cache-control': expect.stringContaining('max-age=3600'),
    })
    expect(buildPnrrShareImageResponseHeaders({ cacheable: false })).toEqual({
      'content-type': 'image/png',
      'cache-control': 'no-store',
    })
  })
})

it('uses Romanian despite an English cookie and Accept-Language, and English only for lang=en', async () => {
  const readFacts = async () => makeFacts('pnrr-release-v1:language-fixture', 22222)
  const url = 'https://example.test/pnrr/share-image.png'
  const headers = { Cookie: 'user-locale=en', 'Accept-Language': 'en-GB,en;q=0.9' }
  const draw = vi.spyOn(ShareWorkerPool.prototype, 'run')
  try {
    const implicit = await handlePnrrShareImageRequest(new Request(url, { headers }), { readFacts })
    const explicitRo = await handlePnrrShareImageRequest(new Request(url + '?lang=ro'), { readFacts })
    const explicitEn = await handlePnrrShareImageRequest(new Request(url + '?lang=en'), { readFacts })
    const bytes = Buffer.from(await implicit.arrayBuffer())
    expect(implicit.headers.get('cache-control')).toContain('s-maxage')
    expect(bytes.equals(Buffer.from(await explicitRo.arrayBuffer()))).toBe(true)
    expect(bytes.equals(Buffer.from(await explicitEn.arrayBuffer()))).toBe(false)
    expect(draw.mock.calls.map(([job]) => job.locale)).toEqual(['ro', 'en'])
    expect(draw.mock.calls[0][0].data).toMatchObject({ title: 'Planul Național de Redresare și Reziliență' })
    expect(draw.mock.calls[1][0].data).toMatchObject({ title: 'National Recovery and Resilience Plan' })
  } finally {
    draw.mockRestore()
  }
})
